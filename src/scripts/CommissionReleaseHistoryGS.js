// ============================================================
// CommissionReleaseHistoryGS.gs — Release History CRUD & Reporting
// ============================================================

function getReleaseHistorySheet_() {
  const ss = getTargetSpreadsheet();
  let sh = ss.getSheetByName(SHEET_RELEASE_HISTORY);
  if (!sh) {
    sh = ss.insertSheet(SHEET_RELEASE_HISTORY);
    const headers = [
      "Timestamp", "Voucher No.", "Release Date", "Sale ID", "Sales Agent",
      "Developer", "Buyer's Name", "Project", "Unit ID", "TSP",
      "Overall Rate (%)", "SA Net Released (₱)", "Others Net Released (₱)",
      "Total Net Released (₱)", "Breakdown JSON"
    ];
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight("bold").setBackground("#222689").setFontColor("#ffffff");
    sh.setFrozenRows(1);
  }
  return sh;
}

// Extracts a 4-digit year from a date string in either "MM/dd/yyyy" or
// "yyyy-MM-dd" (the raw value <input type="date"> submits) format, falling
// back to any 4-digit run found in the string. Used so Commission Release
// History's year filter works no matter which format a given row's Release
// Date happens to be stored in.

function ensureReleaseHistorySaleYearColumn_() {
  const sh = getReleaseHistorySheet_();
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(h => String(h || '').trim());
  if (headers.indexOf('Sale Year') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('Sale Year');
  }
}

function ensureReleaseHistoryStatusColumn_() {
  const sh = getReleaseHistorySheet_();
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(h => String(h || '').trim());
  if (headers.indexOf('Status') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('Status');
  }
}

function ensureReleaseHistoryOverrideColumn_() {
  const sh = getReleaseHistorySheet_();
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(h => String(h || '').trim());
  if (headers.indexOf('Override') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('Override');
  }
}


function updateCommissionReleaseHistoryStatus(rowNumber, newStatus) {
  try {
    return updateCommissionReleaseHistoryStatusCore_(rowNumber, newStatus);
  } finally {
    bumpReleaseHistoryVersion_();
  }
}

// Cash incentives are extra payments, not commission deductions.
function agentCommissionReleaseNet_(totalNet, breakdownJson) {
  const lines = JSON.parse(breakdownJson || '[]');
  if (!Array.isArray(lines)) {
    throw new Error('Invalid release breakdown');
  }

  const incentiveNet = lines.reduce(function (sum, line) {
    if (
      !line ||
      String(line.position || '').trim().toUpperCase() !== 'SA' ||
      !/\bcash[\s-]+incentives?\b/i.test(String(line.particulars || ''))
    ) {
      return sum;
    }

    return sum + (Number(line.net) || 0);
  }, 0);

  return Math.max(
    0,
    Math.round(((Number(totalNet) || 0) - incentiveNet) * 100) / 100
  );
}

function updateCommissionReleaseHistoryStatusCore_(rowNumber, newStatus) {

  try {

    ensureReleaseHistoryStatusColumn_();

    const sh = getReleaseHistorySheet_();

    const headers =
      sh.getRange(1, 1, 1, sh.getLastColumn())
        .getValues()[0]
        .map(h => String(h || '').trim());

    const statusColIdx = headers.indexOf('Status');

    if (statusColIdx === -1) {
      return {
        success: false,
        error: 'Status column not found'
      };
    }

    const rn = parseInt(rowNumber, 10);
    const lastRow = sh.getLastRow();

    if (isNaN(rn) || rn < 2 || rn > lastRow) {
      return {
        success: false,
        error: 'Invalid row number: ' + rowNumber
      };
    }

    // Read OLD status before changing the cell.
    const oldStatus = String(
      sh.getRange(rn, statusColIdx + 1).getValue() || ''
    ).trim();

    const status =
      String(newStatus || '').trim() === 'Released'
        ? 'Released'
        : 'Pending';

    // Read the row ONCE.
    const rowData = sh.getRange(
      rn,
      1,
      1,
      sh.getLastColumn()
    ).getValues()[0];

    const getValue = function(name) {
      const index = headers.indexOf(name);
      return index !== -1 ? rowData[index] : '';
    };

    // Use the saved sale year for both release and reversal; never guess from release date.
    const releaseSaleYear = String(getValue('Sale Year') || '').trim();
    if (!/^\d{4}$/.test(releaseSaleYear)) {
      return { success: false, error: 'Cannot change release status: fill in the correct Sale Year first.' };
    }
    const linkedSaleId = String(getValue('Sale ID') || '').trim();
    const linkedSale = linkedSaleId
      ? findSaleRowAcrossYearSheets_(getTargetSpreadsheet(), linkedSaleId, releaseSaleYear) : null;
    if (!linkedSale) {
      return { success: false, error: 'Cannot change release status: Sale ID ' + linkedSaleId +
        ' was not found in ' + releaseSaleYear + ' Sales.' };
    }
    // Validate before changing status or triggering milestone, email, or Drive actions.
    if (status === 'Released') {
      const saleValues = linkedSale.sheet.getRange(
        linkedSale.row, 1, 1, linkedSale.headers.length
      ).getValues()[0];
      const normalizeReleaseField = function(value) {
        return String(value == null ? '' : value).trim().replace(/\s+/g, ' ').toUpperCase();
      };
      for (const field of ['Developer', 'Unit ID']) {
        const saleColumn = findCol(linkedSale.headers, field);
        const releaseValue = normalizeReleaseField(getValue(field));
        const saleValue = saleColumn === -1 ? '' : normalizeReleaseField(saleValues[saleColumn]);
        if (!releaseValue || !saleValue || releaseValue !== saleValue) {
          return {
            success: false,
            error: 'Cannot release: ' + (field === 'Unit ID' ? 'Block/Unit (Unit ID)' : field) +
              ' must be filled in and match Sale ID ' + linkedSaleId + ' in its Sales Year sheet.'
          };
        }
      }
    }

    sh.getRange(rn, statusColIdx + 1).setValue(status);

    const salesAgent =
      getValue('Sales Agent') ||
      getValue("Sales Agent's Name") ||
      '';

    const voucherNo =
      getValue('Voucher No.') ||
      '';

    // ============================================================
    // APPLY / REVERSE MILESTONE AMOUNTS
    // ============================================================

    const saleId = getValue('Sale ID') || '';

    const saNet =
      Math.round(
        (Number(getValue('SA Net Released (₱)')) || 0) * 100
      ) / 100;

    const othersNet =
      Math.round(
        (Number(getValue('Others Net Released (₱)')) || 0) * 100
      ) / 100;

    let milestoneApplied = false;
    let milestoneError = null;

    if (saleId && status !== oldStatus) {

      const isNowReleased = (status === 'Released');

      try {

        const agentCommissionNet = agentCommissionReleaseNet_(
          saNet,
          getValue('Breakdown JSON') || getValue('Lines JSON')
        );

        if (agentCommissionNet > 0) {

          const agentResult =
            updateCommissionRelease(
              saleId,
              'partial',
              agentCommissionNet,
              isNowReleased,
              releaseSaleYear
            );

          if (
            agentResult &&
            agentResult.success === false
          ) {

            milestoneError =
              agentResult.error ||
              'Agent Released Commission update failed';

          } else {

            milestoneApplied = true;

          }
        }

        if (othersNet > 0) {

          if (
            typeof updateWholeCommissionRelease === 'function'
          ) {

            const companyResult =
              updateWholeCommissionRelease(
                saleId,
                othersNet,
                isNowReleased,
                releaseSaleYear
              );

            if (
              companyResult &&
              companyResult.success === false &&
              !milestoneError
            ) {

              milestoneError =
                companyResult.error ||
                'Company Released Commission update failed';

            } else {

              milestoneApplied = true;

            }

          } else if (!milestoneError) {

            milestoneError =
              'updateWholeCommissionRelease is not available';

          }
        }

      } catch (milestoneEx) {

        milestoneError = milestoneEx.toString();

      }


      try {
        const lines = JSON.parse(getValue('Breakdown JSON') || '[]');
        const caResult = syncCashAdvanceFromRelease_(saleId, lines, isNowReleased, releaseSaleYear);
        if (caResult && caResult.success === false && !milestoneError) milestoneError = caResult.error;
      } catch (caEx) {
        if (!milestoneError) milestoneError = 'CA sync: ' + caEx.toString();
      }


    }


    // ============================================================
    // RELEASED
    // Fan email out to every recipient in the breakdown.
    // ============================================================

    if (status === 'Released' && oldStatus !== 'Released') {

      try {

        const saleYear =
          getValue('Sale Year') ||
          extractYearFromDateStr_(
            getValue('Release Date')
          );

        const developer =
          getValue('Developer') || '';

        const buyer =
          getValue("Buyer's Name") ||
          getValue('Buyer') ||
          '';

        const project =
          getValue('Project') ||
          getValue("Project's Name") ||
          '';

        const unitId =
          getValue('Unit ID') || '';

        const overrideValue =
          getValue('Override');

        const isOverride =
          overrideValue === true ||
          String(overrideValue).toLowerCase() === 'true';


        // ========================================================
        // AGENT PICTURE
        // ========================================================

        const agentPictureBlob =
          getAgentPictureBlobForEmail_(
            salesAgent,
            saleYear
          );


        // ========================================================
        // READ BREAKDOWN
        // ========================================================

        let allLines = [];

        try {

          allLines =
            JSON.parse(
              getValue('Breakdown JSON') || '[]'
            );

        } catch (parseErr) {

          console.error(
            'Breakdown JSON parse failed: ' +
            parseErr.toString()
          );

        }


        // ========================================================
        // BASE SLIP DATA
        // ========================================================

        const slipData = {

          releaseDateFmt:
            getValue('Release Date') || '',

          smName:
            salesAgent,

          nameLabel:
            POSITION_NAME_LABELS['SA'],

          voucherNo:
            voucherNo,

          tsp:
            getValue('TSP') || 0,

          overallRate:
            getValue('Overall Rate (%)') || 0,

          buyer:
            buyer,

          projectName:
            project,

          unitId:
            unitId,

          lines:
            allLines

        };


        // ========================================================
        // GROUP EVERY RECIPIENT
        //
        // SA
        // SM
        // OM
        // COFOUNDER
        // FOUNDER
        // ========================================================

        const recipients =
          groupSlipLinesByRecipient_(
            allLines,
            salesAgent
          );


        // ========================================================
        // SAFETY NET
        //
        // If nothing recognizable is found in Breakdown JSON,
        // send one email to the Sales Agent.
        // ========================================================

        if (recipients.length === 0) {

          const fallbackResult =
            sendReleaseCongratulationsEmail({

              salesAgent:
                salesAgent,

              voucherNo:
                voucherNo,

              saleId:
                saleId,

              saleYear:
                saleYear,

              developer:
                developer,

              buyer:
                buyer,

              project:
                project,

              unitId:
                unitId,

              totalNetReleased:
                Number(
                  getValue('Total Net Released (₱)') ||
                  getValue('Net Released') ||
                  0
                ),

              override:
                isOverride,

              agentPictureBlob:
                agentPictureBlob,

              pdfs:
                [],

              rowNumber:
                rn

            });


          return {

            success: true,

            row: rn,

            status: status,

            emailSent:
              fallbackResult &&
              fallbackResult.success === true,

            emailError:
              fallbackResult &&
              !fallbackResult.success
                ? fallbackResult.error
                : null

          };

        }


        // ========================================================
        // EMAIL EACH RECIPIENT
        // ========================================================

        const emailResults = [];

        const noEmailRecipients = [];


        recipients.forEach(function(recipient) {

          let personalPdfBlob = null;


          // ======================================================
          // BUILD PERSONAL PDF
          // ======================================================

          try {

            const personalSlipData =
              Object.assign(
                {},
                slipData,
                {

                  smName:
                    recipient.displayName || recipient.name,

                  nameLabel:
                    recipient.label,

                  lines:
                    recipient.lines

                }
              );


            personalPdfBlob =
              generateCommissionSlipPdfBlob_(
                personalSlipData
              );


            // ====================================================
            // SAVE PERSONAL PDF TO PERSON'S DRIVE FOLDER
            // ====================================================

            try {

              const driveResult =
                saveCommissionSlipToDrive_(
                  personalPdfBlob,
                  recipient.name,
                  voucherNo,
                  recipient.position
                );

              console.log(
                'Drive save result for ' +
                recipient.name +
                ' (' +
                recipient.position +
                '): ' +
                JSON.stringify(driveResult)
              );

            } catch (driveError) {

              console.error(
                'Drive save failed for ' +
                recipient.name +
                ' (' +
                recipient.position +
                '): ' +
                driveError.toString()
              );

            }

          } catch (pdfError) {

            console.error(
              'Slip PDF generation failed for ' +
              recipient.name +
              ': ' +
              pdfError.toString()
            );

          }


          // ======================================================
          // GET THIS PERSON'S EMAIL
          // ======================================================

          const recipientEmail =
            getAgentEmail_(
              recipient.name
            );


          if (!recipientEmail) {

            noEmailRecipients.push(
              recipient.name +
              ' (' +
              (recipient.position || 'SA') +
              ')'
            );

            return;

          }


          // ======================================================
          // ATTACH PERSONAL PDF
          // ======================================================

          const recipientPdfAttachments = [];


          if (personalPdfBlob) {

            try {

              recipientPdfAttachments.push({

                filename:
                  'Commission-Release-' +
                  (voucherNo || 'slip') +
                  '.pdf',

                content:
                  Utilities.base64Encode(
                    personalPdfBlob.getBytes()
                  )

              });

            } catch (attachErr) {

              console.error(
                'Could not attach PDF for ' +
                recipient.name +
                ': ' +
                attachErr.toString()
              );

            }

          }


          // ======================================================
          // CALCULATE THIS RECIPIENT'S NET
          // ======================================================

          const recipientNet =
            (recipient.lines || []).reduce(
              function(sum, line) {

                return (
                  sum +
                  (parseFloat(line.net) || 0)
                );

              },
              0
            );


          // ======================================================
          // SEND EMAIL
          // ======================================================

          const emailResult = sendReleaseCongratulationsEmail({
            salesAgent: recipient.displayName || recipient.name,   // ← changed
            voucherNo: voucherNo,
            saleId: saleId,
            saleYear: saleYear,
            developer: developer,
            buyer: buyer,
            project: project,
            unitId: unitId,
            totalNetReleased: recipientNet,
            override: isOverride,
            agentPictureBlob: recipient.position === 'SA' ? agentPictureBlob : null,
            pdfs: recipientPdfAttachments,
            rowNumber: rn,
            recipientName: recipient.name,
            recipientPosition: recipient.position,
            recipientEmailOverride: recipientEmail,
            roleLabel: POSITION_ROW_LABELS[recipient.position] || 'Sales Agent'   // ← new
          });


          emailResults.push({

            name:
              recipient.name,

            position:
              recipient.position,

            email:
              recipientEmail,

            success:
              emailResult &&
              emailResult.success === true,

            error:
              emailResult &&
              !emailResult.success
                ? emailResult.error
                : null

          });


          console.log(
            'Release email result for ' +
            recipient.name +
            ': ' +
            JSON.stringify(emailResult)
          );

        });


        // ========================================================
        // REPORT PEOPLE WITH NO EMAIL
        // ========================================================

        if (noEmailRecipients.length > 0) {

          try {

            MailApp.sendEmail({

              to:
                'innersparcrealty.finance@gmail.com',

              subject:
                '⚠️ Commission released — missing email(s) for ' +
                (voucherNo || saleId || 'a release'),

              body:

                'Voucher: ' +
                voucherNo +

                '\n' +

                'Sale ID: ' +
                saleId +

                '\n\n' +

                'This commission release has already been recorded as Released. ' +

                'The following recipient(s) could not be emailed because they have ' +

                'no email address on file in the Agent Aliases sheet:' +

                '\n\n' +

                noEmailRecipients.join('\n') +

                '\n\n' +

                'Add their email in the Agent Aliases sheet so future releases reach them automatically.'

            });

          } catch (reportErr) {

            console.error(
              'Failed to send no-email report: ' +
              reportErr.toString()
            );

          }

        }


        // ========================================================
        // RETURN RESULT
        // ========================================================

        return {

          success:
            true,

          row:
            rn,

          status:
            status,

          emailSent:
            emailResults.some(
              function(result) {
                return result.success;
              }
            ),

          emailResults:
            emailResults,

          skippedNoEmail:
            noEmailRecipients

        };


      } catch (releaseError) {

        console.error(
          'Release processing failed: ' +
          releaseError.toString()
        );

        return {

          success:
            true,

          row:
            rn,

          status:
            status,

          emailSent:
            false,

          emailError:
            releaseError.toString()

        };

      }

    }


    // ============================================================
    // PENDING
    // Remove previously saved PDFs from Drive.
    // ============================================================

    if (status === 'Pending') {

      try {

        console.log(
          'Pending - removing commission PDF from Drive'
        );

        console.log(
          'Sales Agent: ' +
          salesAgent
        );

        console.log(
          'Voucher No.: ' +
          voucherNo
        );

        // Reset acknowledgement data inside Breakdown JSON
        const breakdownColIdx = headers.indexOf('Breakdown JSON');

        if (breakdownColIdx > -1) {
          const breakdownCell = sh.getRange(rowNumber, breakdownColIdx + 1);
          const breakdownValue = breakdownCell.getValue();

          try {
            const breakdown = JSON.parse(String(breakdownValue || '[]'));

            const resetBreakdown = breakdown.map(function(line) {
              const position = String(line.position || '').toUpperCase().trim();

              // FUNDS does not participate in acknowledgement
              if (position === 'FUNDS') {
                return line;
              }

              return Object.assign({}, line, {
                acknowledged: false,
                acknowledgedBy: '',
                acknowledgedAt: '',
                // Reset open-tracking too, so re-releasing starts a fresh read history
                opened: false,
                openedAt: '',
                lastOpenedAt: '',
                openCount: 0
              });
            });

            breakdownCell.setValue(JSON.stringify(resetBreakdown));

          } catch (e) {
            console.warn('Could not reset acknowledgement in Breakdown JSON:', e);
          }
        }


        const breakdownLines =
          JSON.parse(
            getValue('Breakdown JSON') || '[]'
          );


        const recipients =
          groupSlipLinesByRecipient_(
            breakdownLines,
            salesAgent
          );


        console.log(
          'Pending - removing commission PDFs from Drive for: ' +
          recipients
            .map(function(r) {
              return r.name;
            })
            .join(', ')
        );


        console.log(
          'Voucher No.: ' +
          voucherNo
        );


        recipients.forEach(
          function(recipient) {

            try {

              removeCommissionSlipFromDrive_(
                recipient.name,
                voucherNo,
                recipient.position
              );

            } catch (driveError) {

              console.error(
                'Drive PDF removal failed for ' +
                recipient.name +
                ' (' +
                recipient.position +
                '): ' +
                driveError.toString()
              );

            }

          }
        );


      } catch (driveError) {

        console.error(
          'Drive PDF removal failed: ' +
          driveError.toString()
        );

      }


      // ==========================================================
      // CLEAR ACKNOWLEDGEMENT
      // ==========================================================

      try {
        ensureReleaseHistoryAcknowledgeColumns_();
        ensureReleaseHistoryOpenColumns_();

        const currentHeaders =
          sh.getRange(
            1,
            1,
            1,
            sh.getLastColumn()
          )
          .getValues()[0]
          .map(
            h => String(h || '').trim()
          );

        const ackColIdx = currentHeaders.indexOf('Acknowledged');
        const ackAtColIdx = currentHeaders.indexOf('Acknowledged At');
        const openedColIdx = currentHeaders.indexOf('Opened');
        const firstOpenedAtColIdx = currentHeaders.indexOf('First Opened At');

        if (ackColIdx > -1) {
          sh.getRange(rn, ackColIdx + 1).setValue('');
        }
        if (ackAtColIdx > -1) {
          sh.getRange(rn, ackAtColIdx + 1).setValue('');
        }
        if (openedColIdx > -1) {
          sh.getRange(rn, openedColIdx + 1).setValue('');
        }
        if (firstOpenedAtColIdx > -1) {
          sh.getRange(rn, firstOpenedAtColIdx + 1).setValue('');
        }

        console.log(
          'Acknowledged/Opened columns cleared for row ' + rn
        );

      } catch (ackClearError) {
        console.error(
          'Failed to clear Acknowledged/Opened columns: ' +
          ackClearError.toString()
        );
      }

    }


    // ============================================================
    // DEFAULT RETURN
    // ============================================================

    return {

      success:
        true,

      row:
        rn,

      status:
        status,

      emailSent:
        false,

      milestoneApplied:
        milestoneApplied,

      milestoneError:
        milestoneError

    };


  } catch (error) {

    console.error(
      'updateCommissionReleaseHistoryStatus: ' +
      error.toString()
    );

    return {

      success:
        false,

      error:
        error.toString()

    };

  }

}

// ── Delete a Pending Commission Release History row ──
// Released rows can never be deleted here — their Milestone amounts, emails,
// and Drive PDFs are already live; deleting the row would desync everything
// downstream. Only a still-Pending row (no side effects applied yet) is safe.
function deleteCommissionReleaseHistoryRow(rowNumber) {
  try {
    ensureReleaseHistoryStatusColumn_();
    const sh = getReleaseHistorySheet_();
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
      .map(h => String(h || '').trim());
    const statusColIdx = headers.indexOf('Status');

    const rn = parseInt(rowNumber, 10);
    const lastRow = sh.getLastRow();
    if (isNaN(rn) || rn < 2 || rn > lastRow) {
      return { success: false, error: 'Invalid row number: ' + rowNumber };
    }

    const status = statusColIdx !== -1
      ? String(sh.getRange(rn, statusColIdx + 1).getValue() || 'Pending').trim()
      : 'Pending';

    if (status.toLowerCase() === 'released') {
      return { success: false, error: 'Cannot delete a Released commission release. Only Pending releases can be deleted.' };
    }

    sh.deleteRow(rn);
    bumpReleaseHistoryVersion_();
    return { success: true };
  } catch (error) {
    console.error('deleteCommissionReleaseHistoryRow:', error.toString());
    return { success: false, error: error.toString() };
  }
}

// ── Update a Pending Commission Release History row in place ──
// Same restriction as delete: only Pending rows may be edited, since a
// Released row's amounts are already applied to Milestone and its slips
// already emailed out.
function updateCommissionReleaseHistoryRow(rowNumber, payload) {
  try {
    ensureReleaseHistorySaleYearColumn_();
    ensureReleaseHistoryOverrideColumn_();
    ensureReleaseHistoryStatusColumn_();

    const sh = getReleaseHistorySheet_();
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
      .map(h => String(h || '').trim());

    const rn = parseInt(rowNumber, 10);
    const lastRow = sh.getLastRow();
    if (isNaN(rn) || rn < 2 || rn > lastRow) {
      return { success: false, error: 'Invalid row number: ' + rowNumber };
    }

    const currentRow = sh.getRange(rn, 1, 1, sh.getLastColumn()).getValues()[0];

    const statusColIdx = headers.indexOf('Status');
    const currentStatus = statusColIdx !== -1
      ? String(currentRow[statusColIdx] || 'Pending').trim()
      : 'Pending';

    if (currentStatus.toLowerCase() === 'released') {
      return { success: false, error: 'Cannot edit a Released commission release. Only Pending releases can be edited.' };
    }

    const lines = payload.lines || [];
    let saNet = 0;
    let othersNet = 0;
    lines.forEach(function (l) {
      const net = parseFloat(l.net) || 0;
      if (String(l.position || '').toUpperCase() === 'SA') {
        saNet += net;
      } else {
        othersNet += net;
      }
    });
    saNet = Math.round(saNet * 100) / 100;
    othersNet = Math.round(othersNet * 100) / 100;
    const totalNet = Math.round((saNet + othersNet) * 100) / 100;

    const fieldMap = {
      'Voucher No.': payload.voucherNo || '',
      'Release Date': payload.releaseDate || '',
      'Exp. Date': payload.expectedReleaseDate || '',
      'Expected Release Date': payload.expectedReleaseDate || '',
      'Sale ID': payload.saleId || '',
      'Sales Agent': payload.smName || '',
      "Sales Agent's Name": payload.smName || '',
      'Sale Year': payload.saleYear || extractYearFromDateStr_(payload.releaseDate) || '',
      'Developer': payload.developer || '',
      "Buyer's Name": payload.buyer || '',
      'Buyer': payload.buyer || '',
      'Project': payload.projectName || '',
      "Project's Name": payload.projectName || '',
      'Unit ID': payload.unitId || '',
      'TSP': payload.tsp || 0,
      'Overall Rate (%)': payload.overallRate || 0,
      'Overall Rate': payload.overallRate || 0,
      'SA Net Released (₱)': saNet,
      'Others Net Released (₱)': othersNet,
      'Total Net Released (₱)': totalNet,
      'Net Released': totalNet,
      'Breakdown JSON': JSON.stringify(lines),
      'Lines JSON': JSON.stringify(lines),
      'Override': payload.override === true,
      'Status': 'Pending' // an edit always leaves it Pending — re-release it explicitly
    };

    const updatedRow = headers.map(function (name, i) {
      return fieldMap.hasOwnProperty(name) ? fieldMap[name] : currentRow[i];
    });

    sh.getRange(rn, 1, 1, updatedRow.length).setValues([updatedRow]);
    bumpReleaseHistoryVersion_();

    return { success: true, saNet: saNet, othersNet: othersNet };
  } catch (error) {
    console.error('updateCommissionReleaseHistoryRow:', error.toString());
    return { success: false, error: error.toString() };
  }
}


function submitCommissionRelease(payload) {
  try {
    ensureReleaseHistorySaleYearColumn_();
    ensureReleaseHistoryOverrideColumn_();   // ← add this line

    const sh = getReleaseHistorySheet_();
    const lines = payload.lines || [];

    let saNet = 0;
    let othersNet = 0;
    lines.forEach(function (l) {
      const net = parseFloat(l.net) || 0;
      if (String(l.position || '').toUpperCase() === 'SA') {
        saNet += net;
      } else {
        othersNet += net;
      }
    });
    saNet = Math.round(saNet * 100) / 100;
    othersNet = Math.round(othersNet * 100) / 100;
    const totalNet = Math.round((saNet + othersNet) * 100) / 100;

    // ── Commission Release History (always) ──
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
      .map(function (h) { return String(h || '').trim(); });

    if (headers.length > 0 && headers[0]) {
      const row = headers.map(function (name) {
        if (name === 'Timestamp') return new Date();
        if (name === 'Voucher No.') return payload.voucherNo || '';
        if (name === 'Release Date') return payload.releaseDate || '';
        if (name === 'Exp. Date' || name === 'Expected Release Date') return payload.expectedReleaseDate || '';
        if (name === 'Sale ID') return payload.saleId || '';
        if (name === 'Sales Agent' || name === "Sales Agent's Name") return payload.smName || '';
        if (name === 'Sale Year') return payload.saleYear || extractYearFromDateStr_(payload.releaseDate) || '';
        if (name === 'Developer') return payload.developer || '';
        if (name === "Buyer's Name" || name === 'Buyer') return payload.buyer || '';
        if (name === 'Project' || name === "Project's Name") return payload.projectName || '';
        if (name === 'Unit ID') return payload.unitId || '';
        if (name === 'TSP') return payload.tsp || 0;
        if (name === 'Overall Rate (%)' || name === 'Overall Rate') return payload.overallRate || 0;
        if (name === 'SA Net Released (₱)') return saNet;
        if (name === 'Others Net Released (₱)') return othersNet;
        if (name === 'Total Net Released (₱)' || name === 'Net Released') return totalNet;
        if (name === 'Breakdown JSON' || name === 'Lines JSON') return JSON.stringify(lines);
        if (name === 'Override') return payload.override === true;
        if (name === 'Status') return 'Pending';
        return '';
      });
      sh.appendRow(row);
    } else {
      sh.appendRow([
        new Date(), payload.voucherNo || '', payload.expectedReleaseDate || '',
        payload.releaseDate || '', payload.saleId || '', payload.smName || '',
        payload.developer || '', payload.buyer || '', payload.projectName || '',
        payload.unitId || '', payload.tsp || 0, payload.overallRate || 0,
        saNet, othersNet, totalNet, JSON.stringify(lines),
        payload.override === true, payload.saleYear || '', 'Pending'
      ]);
    }

    // NOTE: Milestone (Released Commission / Company Released Commission) is
    // intentionally NOT touched here anymore. It only gets applied when this
    // row's Status is flipped to "Released" in Commission Release History —
    // see updateCommissionReleaseHistoryStatus().

    bumpReleaseHistoryVersion_();

    return {
      success: true,
      saNet: saNet,
      othersNet: othersNet
    };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}


// Returns Commission Release History rows, most recent first.
// year is optional ("all" or a 4-digit year), matched against Release Date.
// Safely extracts a valid 4-digit year (2000–2099) from a Date object or date/year string
function normalizeYear4_(val) {
  if (val == null || val === '') return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    const yr = Number(Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy'));
    return (yr >= 2000 && yr <= 2099) ? String(yr) : '';
  }
  const m = String(val).trim().match(/\b20\d{2}\b/);
  return m ? m[0] : '';
}

// Returns Commission Release History rows, most recent first.
// yearFilter is optional ("all" or a 4-digit year), matched against Release Date
// (falling back to Sale Year only when Release Date has no valid year).
function getCommissionReleaseHistory(yearFilter, failOnError) {
  try {
    ensureReleaseHistoryStatusColumn_();
    const sh = getReleaseHistorySheet_();
    if (!sh || sh.getLastRow() < 2) return [];

    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const data = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();

    let rows = data.map(function (row, idx) {
      const obj = {};
      headers.forEach(function (h, i) {
        var v = row[i];
        if (v instanceof Date) {
          v = Utilities.formatDate(v, Session.getScriptTimeZone(), 'MM/dd/yyyy');
        }
        obj[String(h || '').trim()] = v;
      });
      obj['Row Number'] = idx + 2; // actual sheet row, used by the Status button
      if (!obj['Status']) obj['Status'] = 'Pending';
      return obj;
    });

    rows.reverse(); // newest first

    if (yearFilter && String(yearFilter).toLowerCase() !== 'all') {
      var y = normalizeYear4_(yearFilter) || String(yearFilter).trim();
      rows = rows.filter(function (r) {
        var releaseYear = normalizeYear4_(r['Release Date']);
        var saleYear = normalizeYear4_(r['Sale Year']);
        var effectiveYear = releaseYear || saleYear;
        return effectiveYear === y;
      });
    }

    return rows;
  } catch (e) {
    console.error('getCommissionReleaseHistory:', e);
    if (failOnError) throw e;
    return [];
  }
}

// Returns the distinct years present in Commission Release History (from the
// "Sale Year" column, falling back to Release Date), sorted newest-first, so
// the History tab's year dropdown only ever shows years that actually have
// data — plus the current year, even if it's still empty.
// Report dates are calendar dates in the sheet, never browser UTC timestamps.
function releaseReportDate_(value) {
  var s = String(value || '').trim();
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) {
    var us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (!us) return '';
    m = [s, us[3], us[1], us[2]];
  }
  var y = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  var d = new Date(y, month - 1, day);
  if (d.getFullYear() !== y || d.getMonth() !== month - 1 || d.getDate() !== day) return '';
  return m[1] + '-' + ('0' + month).slice(-2) + '-' + ('0' + day).slice(-2);
}

function buildCommissionReleaseReport_(rows, start, end) {
  if (!releaseReportDate_(start) || !releaseReportDate_(end) || start > end) {
    throw new Error('Select a valid start and end date, with start on or before end.');
  }
  function cents(value) {
    var n = Number(String(value == null ? 0 : value).replace(/[₱,\s]/g, ''));
    if (!isFinite(n)) throw new Error('A release contains an invalid amount. Please correct it before reporting.');
    return Math.round(n * 100);
  }
  var allTotal = 0, rangeTotal = 0, invalidDates = 0;
  var entries = [];
  rows.forEach(function (r) {
    if (String(r.Status || '').trim().toLowerCase() !== 'released') return;
    var total = cents(r['Total Net Released (₱)']);
    allTotal += total;
    var date = releaseReportDate_(r['Release Date']);
    if (!date) { invalidDates++; return; }
    if (date < start || date > end) return;
    var lines;
    try { lines = JSON.parse(r['Breakdown JSON'] || '[]'); } catch (e) { lines = []; }
    if (!Array.isArray(lines)) lines = [];
    var roles = lines.filter(function (l) { return l && typeof l === 'object'; }).map(function (l) {
      return { role: String(l.position || 'Unspecified'), name: String(l.name || ''), particulars: String(l.particulars || ''), net: cents(l.net) / 100 };
    });
    var roleTotal = roles.reduce(function (sum, l) { return sum + cents(l.net); }, 0);
    rangeTotal += total;
    entries.push({ date: date, voucher: r['Voucher No.'] || '', sale: r['Sale ID'] || '',
      agent: r['Sales Agent'] || '', developer: r.Developer || '', unit: r['Unit ID'] || '',
      total: total / 100, roles: roles,
      note: !roles.length ? 'Role breakdown unavailable' : roleTotal !== total ? 'Role amounts differ from recorded release total' : '' });
  });
  entries.sort(function (a, b) { return a.date.localeCompare(b.date); });
  return { start: start, end: end, entries: entries, total: rangeTotal / 100,
    allTotal: allTotal / 100, invalidDates: invalidDates };
}

function getCommissionReleaseReport(start, end) {
  return buildCommissionReleaseReport_(getCommissionReleaseHistory('all', true), start, end);
}

function getReleaseHistoryYears() {
  try {
    const sh = getReleaseHistorySheet_();
    if (!sh || sh.getLastRow() < 2) return [String(new Date().getFullYear())];

    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
      .map(h => String(h || '').trim());
    const saleYearIdx = headers.indexOf('Sale Year');
    const releaseDateIdx = headers.indexOf('Release Date');

    const data = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    const years = new Set();

    data.forEach(row => {
      const releaseY = releaseDateIdx > -1 ? normalizeYear4_(row[releaseDateIdx]) : '';
      const saleY = saleYearIdx > -1 ? normalizeYear4_(row[saleYearIdx]) : '';
      const y = releaseY || saleY;
      if (y) years.add(y);
    });

    years.add(String(new Date().getFullYear())); // always offer the current year

    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  } catch (e) {
    console.error('getReleaseHistoryYears:', e);
    return [String(new Date().getFullYear())];
  }
}


// ── Commission Release History live-refresh version ──
function bumpReleaseHistoryVersion_() {
  try {
    PropertiesService.getScriptProperties()
      .setProperty('CRH_VERSION', String(Date.now()));
  } catch (e) {
    console.error('bumpReleaseHistoryVersion_: ' + e.toString());
  }
}

// Called by the browser every few seconds. Very cheap.
function getReleaseHistoryVersion() {
  return PropertiesService.getScriptProperties().getProperty('CRH_VERSION') || '0';
}

function debugReleaseHistory() {
  const sh = getReleaseHistorySheet_();
  const all = getCommissionReleaseHistory('all', true);
  const noYear = all
    .filter(r => !normalizeYear4_(r['Release Date']) && !normalizeYear4_(r['Sale Year']))
    .map(r => r['Row Number']);

  const byYear = {};
  all.forEach(r => {
    const y = normalizeYear4_(r['Release Date']) || normalizeYear4_(r['Sale Year']) || 'NONE';
    byYear[y] = (byYear[y] || 0) + 1;
  });

  Logger.log(JSON.stringify({
    sheetDataRows: sh.getLastRow() - 1,
    returnedForAll: all.length,
    rowsWithNoYear: noYear,
    countsByYear: byYear
  }, null, 2));
}
// ── Record an email open directly on the matching Breakdown JSON object ──
