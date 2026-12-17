// ============================================================
// CommissionEmailTrackingGS.gs — Release Emails, Open & Ack Tracking
// ============================================================

function testReleaseCongratulationsEmail() {
  const result = sendReleaseCongratulationsEmail({
    salesAgent: "Test Sales Agent",
    voucherNo: "TEST-001",
    totalNetReleased: 50000
  });

  console.log(result);
}










// ============================================================
// COMMISSION RELEASE CONGRATULATIONS EMAIL
//
// Sent when Commission Release History changes:
//
// Pending → Released
//
// Includes:
// - Inner SPARC company logo
// - Sales Agent profile picture
// - Sales Agent name
// - Voucher No.
// - Sale ID
// - Developer
// - Buyer's Name
// - Project
// - Unit ID
// - Total Net Commission Released
// - Commission slip PDF attachment(s)
//
// Does NOT show internal company release information such as:
// - Override
// - Without Override
// ============================================================

function sendReleaseCongratulationsEmail(data) {

  try {

    // ============================================================
    // RECIPIENT
    // ============================================================

    const DEFAULT_RELEASE_RECIPIENT =
      'carvajal.innersparc@gmail.com';

    const agentEmail =
      data.recipientEmailOverride || getAgentEmail_(data.salesAgent);

    const recipient =
      agentEmail || DEFAULT_RELEASE_RECIPIENT;

    if (!recipient) {
      return {
        success: false,
        error: 'No recipient email.'
      };
    }


    // ============================================================
    // BASIC DATA
    // ============================================================

    const agentName =
      data.salesAgent || 'Sales Agent';

    const roleLabel =
      data.roleLabel || 'Sales Agent';

    const voucherNo =
      data.voucherNo || '-';

    const saleId =
      data.saleId || '-';

    const saleYear =
      data.saleYear || '-';

    const developer =
      data.developer || '-';

    const buyer =
      data.buyer || '-';

    const project =
      data.project || '-';

    const unitId =
      data.unitId || '-';

    const amount =
      Number(data.totalNetReleased || 0);


    // ============================================================
    // FORMAT COMMISSION AMOUNT
    // ============================================================

    const formattedAmount =
      '₱' +
      amount.toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });


    // ============================================================
    // EMAIL SUBJECT
    // ============================================================

    const subject =
      `🎉 Commission Released — ${voucherNo}`;


    // ============================================================
    // INLINE IMAGES
    // ============================================================

    const inlineImages = {};


    // ============================================================
    // COMPANY LOGO
    // ============================================================

    let companyLogoHtml = '';

    try {

      if (
        typeof CRT_LOGO_SRC !== 'undefined' &&
        CRT_LOGO_SRC
      ) {

        let logoBase64 =
          CRT_LOGO_SRC;

        logoBase64 =
          logoBase64.replace(
            /^data:image\/png;base64,/,
            ''
          );

        const logoBlob =
          Utilities.newBlob(
            Utilities.base64Decode(logoBase64),
            'image/png',
            'inner-sparc-logo.png'
          );

        inlineImages.companyLogo =
          logoBlob;

        companyLogoHtml = `
          <div style="
            text-align:center;
            padding:5px 0 10px 0;
          ">

            <img
              src="cid:companyLogo"
              alt="Inner SPARC Realty Corporation"
              style="
                width:260px;
                max-width:80%;
                height:auto;
                display:block;
                margin:0 auto;
              "
            >

          </div>
        `;

      }

    } catch (logoError) {

      console.warn(
        'Could not load company logo:',
        logoError.toString()
      );

    }


    // ============================================================
    // AGENT PROFILE IMAGE
    // ============================================================

    let agentImageHtml = '';

    try {

      if (data.agentPictureBlob) {

        const agentBlob =
          data.agentPictureBlob
            .setName('agent-profile.png');

        inlineImages.agentProfile =
          agentBlob;

        agentImageHtml = `
          <div style="
            text-align:center;
            margin:5px 0 18px 0;
          ">

            <img
              src="cid:agentProfile"
              alt="Sales Agent"
              width="115"
              height="115"
              style="
                width:115px;
                height:115px;
                border-radius:60px;
                object-fit:cover;
                display:block;
                margin:0 auto;
                border:5px solid #0B7A53;
                box-shadow:0 3px 10px rgba(0,0,0,0.15);
              "
            >

          </div>
        `;

      }

    } catch (agentImageError) {

      console.warn(
        'Could not load agent profile image:',
        agentImageError.toString()
      );

    }


    // ============================================================
    // ANIMATED SCROLL ARROW
    //
    // Convert the existing Base64 GIF into a CID inline image.
    // This is more reliable in Gmail/email clients than using
    // the data:image/gif;base64,... URL directly in <img>.
    // ============================================================

    let scrollArrowHtml = '';

    try {

      if (
        typeof SCROLL_ARROW_SRC !== 'undefined' &&
        SCROLL_ARROW_SRC
      ) {

        let arrowBase64 =
          SCROLL_ARROW_SRC;

        arrowBase64 =
          arrowBase64.replace(
            /^data:image\/gif;base64,/,
            ''
          );

        const scrollArrowBlob =
          Utilities.newBlob(
            Utilities.base64Decode(arrowBase64),
            'image/gif',
            'scroll-arrow.gif'
          );

        inlineImages.scrollArrow =
          scrollArrowBlob;

        scrollArrowHtml = `
          <div style="
            text-align:center;
            margin-top:12px;
          ">

            <img
              src="cid:scrollArrow"
              alt="Scroll down"
              width="30"
              style="
                display:block;
                width:30px;
                height:auto;
                margin:0 auto;
              "
            >

          </div>
        `;

      }

    } catch (scrollArrowError) {

      console.warn(
        'Could not load scroll arrow:',
        scrollArrowError.toString()
      );

      // Fallback if the GIF cannot be loaded.
      scrollArrowHtml = `
        <div style="
          text-align:center;
          margin-top:12px;
          font-size:22px;
          font-weight:bold;
        ">
          ↓
        </div>
      `;

    }


    // ============================================================
    // ACKNOWLEDGE BUTTON
    // ============================================================

    const rowNumber =
      data.rowNumber;

    let acknowledgeButtonHtml = '';

    try {

      if (rowNumber) {

        const recipientName = data.recipientName || data.salesAgent || '';
        const recipientPosition = data.recipientPosition || 'SA';
        const ackToken =
          generateAckToken_(
            rowNumber,
            voucherNo,
            recipientName,
            recipientPosition
          );

        const ackUrl =
          getWebAppUrl_() +
          '?action=acknowledge&row=' +
          encodeURIComponent(rowNumber) +
          '&voucher=' +
          encodeURIComponent(voucherNo) +
          '&name=' +
          encodeURIComponent(recipientName) +
          '&position=' +
          encodeURIComponent(recipientPosition) +
          '&token=' +
          encodeURIComponent(ackToken);

        acknowledgeButtonHtml = `
          <div style="
            text-align:center;
            margin-top:30px;
          ">

            <a
              href="${ackUrl}"
              target="_blank"
              style="
                display:inline-block;
                background:#0B7A53;
                color:#ffffff;
                text-decoration:none;
                font-weight:bold;
                font-size:14px;
                padding:14px 32px;
                border-radius:8px;
                box-shadow:0 3px 10px rgba(11,122,83,0.3);
              "
            >
              ✅ I Acknowledge
            </a>

            <p style="
              margin-top:10px;
              color:#999999;
              font-size:11px;
            ">
              Clicking this records your acknowledgement in the Commission Release History.
            </p>

          </div>
        `;

      }

    } catch (ackError) {

      console.warn(
        'Could not build acknowledge button:',
        ackError.toString()
      );

    }


    // ============================================================
    // EMAIL OPEN TRACKING PIXEL
    // ============================================================

    let trackingPixelHtml = '';

    try {

      if (rowNumber) {

        const pixelRecipientName =
          data.recipientName ||
          data.salesAgent ||
          '';

        const pixelRecipientPosition =
          data.recipientPosition ||
          'SA';

        const openToken =
          generateOpenToken_(
            rowNumber,
            voucherNo,
            pixelRecipientName,
            pixelRecipientPosition
          );

        const pixelUrl =
          getWebAppUrl_() +
          '?action=trackopen' +
          '&row=' +
          encodeURIComponent(rowNumber) +
          '&voucher=' +
          encodeURIComponent(voucherNo) +
          '&name=' +
          encodeURIComponent(pixelRecipientName) +
          '&position=' +
          encodeURIComponent(pixelRecipientPosition) +
          '&token=' +
          encodeURIComponent(openToken);

        trackingPixelHtml = `
          <img
            src="${pixelUrl}"
            width="1"
            height="1"
            alt=""
            style="display:block;border:0;width:1px;height:1px;"
          >
        `;

      }

    } catch (pixelError) {

      console.warn(
        'Could not build tracking pixel:',
        pixelError.toString()
      );

    }


    // ============================================================
    // EMAIL HTML
    // ============================================================

    const htmlBody = `

      <div style="
        margin:0;
        padding:30px 12px;
        background:#f4f7f6;
        font-family:Arial,Helvetica,sans-serif;
      ">

        <div style="
          max-width:650px;
          margin:0 auto;
          background:#ffffff;
          border-radius:16px;
          overflow:hidden;
          box-shadow:0 5px 20px rgba(0,0,0,0.08);
        ">


          <!-- ================================================ -->
          <!-- COMPANY BRAND HEADER                             -->
          <!-- ================================================ -->

          <div style="
            background:#ffffff;
            padding:25px 25px 18px 25px;
            text-align:center;
            border-top:6px solid #0B7A53;
          ">

            <img
              src="https://i.imgur.com/TcCQCER.png"
              alt="Inner SPARC Realty Corporation"
              width="72"
              height="72"
              style="
                display:block;
                width:72px;
                height:72px;
                object-fit:contain;
                margin:0 auto 8px auto;
              "
            >

            <div style="
              font-size:20px;
              font-weight:800;
              color:#0B7A53;
              font-style:italic;
            ">
              Inner SPARC Realty Corporation
            </div>

            <div style="
              font-size:13px;
              color:#2454A6;
              font-weight:bold;
              letter-spacing:1.5px;
              margin-top:4px;
            ">
              COMMISSION RELEASE NOTIFICATION
            </div>

          </div>


          <!-- ================================================ -->
          <!-- COMPANY COLOR STRIPE                             -->
          <!-- ================================================ -->

          <div style="
            height:6px;
            background:linear-gradient(
              90deg,
              #0B7A53 0%,
              #2454A6 70%,
              #F28C18 100%
            );
          "></div>


          <!-- ================================================ -->
          <!-- MAIN CONTENT                                     -->
          <!-- ================================================ -->

          <div style="
            padding:35px 30px;
          ">


            <!-- AGENT PHOTO -->

            ${agentImageHtml}


            <!-- CONGRATULATIONS -->

            <div style="
              text-align:center;
            ">

              <h1 style="
                margin:0;
                color:#0B7A53;
                font-size:27px;
                font-weight:700;
              ">
                🎉 Congratulations!
              </h1>

              <div style="
                margin-top:8px;
                color:#2454A6;
                font-size:21px;
                font-weight:bold;
              ">
                ${agentName}
              </div>

              <p style="
                margin:15px 0 0 0;
                color:#555555;
                font-size:15px;
                line-height:1.7;
              ">
                Your commission has been
                <strong style="color:#0B7A53;">
                  successfully released
                </strong>.
              </p>

            </div>


            <!-- ================================================ -->
            <!-- RELEASE DETAILS                                -->
            <!-- ================================================ -->

            <div style="
              margin-top:25px;
            ">

              <div style="
                color:#0B7A53;
                font-size:18px;
                font-weight:bold;
                padding-bottom:10px;
                border-bottom:2px solid #0B7A53;
                margin-bottom:5px;
              ">
                Release Details
              </div>


              <table style="
                width:100%;
                border-collapse:collapse;
                font-size:14px;
              ">


                <!-- SALES AGENT -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${roleLabel}
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    font-weight:bold;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${agentName}
                  </td>

                </tr>


                <!-- VOUCHER -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    Voucher No.
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    font-weight:bold;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${voucherNo}
                  </td>

                </tr>


                <!-- SALE ID -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    Sale ID
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${saleId}
                  </td>

                </tr>


                <!-- DEVELOPER -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    Developer
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${developer}
                  </td>

                </tr>


                <!-- BUYER -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    Buyer's Name
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${buyer}
                  </td>

                </tr>


                <!-- PROJECT -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    Project
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${project}
                  </td>

                </tr>


                <!-- UNIT -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                    border-bottom:1px solid #eeeeee;
                  ">
                    Unit ID
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    text-align:right;
                    border-bottom:1px solid #eeeeee;
                  ">
                    ${unitId}
                  </td>

                </tr>


                <!-- RELEASE DATE / YEAR -->

                <tr>

                  <td style="
                    padding:10px 5px;
                    color:#777777;
                  ">
                    Sale Year
                  </td>

                  <td style="
                    padding:10px 5px;
                    color:#222222;
                    text-align:right;
                  ">
                    ${saleYear}
                  </td>

                </tr>


              </table>

            </div>


            <!-- ================================================ -->
            <!-- PDF NOTICE                                     -->
            <!-- ================================================ -->

            <div style="
              margin-top:28px;
              padding:16px 18px;
              background:#fff9f0;
              border-left:4px solid #F28C18;
              border-radius:6px;
            ">

              <div style="
                color:#555555;
                font-size:13px;
                line-height:1.6;
              ">

                Your commission release has been recorded in
                the <strong>Commission Release History</strong>.

                <br><br>

                The corresponding <strong>commission slip is attached
                to this email</strong> for your records.

                <br>

                ${scrollArrowHtml}

                <div style="
                  text-align:center;
                  color:#777777;
                  font-size:12px;
                  margin-top:2px;
                ">
                  <strong>Scroll below to see your slip.</strong>
                </div>

              </div>

            </div>


            <!-- ACKNOWLEDGE BUTTON -->

            ${acknowledgeButtonHtml}

            <!-- INVISIBLE EMAIL OPEN TRACKING PIXEL -->
            ${trackingPixelHtml}


            <!-- ================================================ -->
            <!-- CLOSING                                        -->
            <!-- ================================================ -->

            <div style="
              text-align:center;
              margin-top:30px;
            ">

              <p style="
                margin:0;
                color:#555555;
                font-size:14px;
                line-height:1.7;
              ">
                Thank you for your hard work and dedication.
                <br>
                Keep closing those sales! 💪
              </p>

            </div>


          </div>


          <!-- ================================================ -->
          <!-- FOOTER                                           -->
          <!-- ================================================ -->

          <div style="
            background:#f7f9f8;
            border-top:1px solid #e5e7eb;
            padding:22px 20px;
            text-align:center;
          ">

            <div style="
              color:#0B7A53;
              font-size:15px;
              font-weight:bold;
            ">
              Inner SPARC Realty Corporation
            </div>

            <div style="
              color:#2454A6;
              font-size:12px;
              font-style:italic;
              margin-top:5px;
            ">
              Find Your Dream Home Today
            </div>

            <div style="
              color:#9ca3af;
              font-size:10px;
              margin-top:12px;
              line-height:1.5;
            ">
              This is an automated message from the Inner SPARC CMS.
              <br>
              Please do not reply directly to this email.
            </div>

          </div>


        </div>

      </div>

    `;


    // ============================================================
    // PDF ATTACHMENTS
    // ============================================================

    const attachments = [];


    if (Array.isArray(data.pdfs)) {

      data.pdfs.forEach(function(p) {

        if (
          p &&
          p.content &&
          p.filename
        ) {

          try {

            attachments.push(
              Utilities.newBlob(
                Utilities.base64Decode(p.content),
                'application/pdf',
                p.filename
              )
            );

          } catch (pdfError) {

            console.error(
              'Failed to prepare PDF attachment:',
              p.filename,
              pdfError.toString()
            );

          }

        }

      });

    }


    // ============================================================
    // MAIL OPTIONS
    // ============================================================

    const mailOpts = {

      to: recipient,

      subject: subject,

      htmlBody: htmlBody,

      name:
        'Inner SPARC Realty Corporation'

    };


    // ============================================================
    // PDF ATTACHMENTS
    // ============================================================

    if (attachments.length > 0) {

      mailOpts.attachments =
        attachments;

    }


    // ============================================================
    // INLINE IMAGES
    //
    // Includes:
    // - Company logo
    // - Agent profile
    // - Animated scroll arrow
    // ============================================================

    if (
      Object.keys(inlineImages).length > 0
    ) {

      mailOpts.inlineImages =
        inlineImages;

    }


    // ============================================================
    // SEND EMAIL
    // ============================================================

    MailApp.sendEmail(mailOpts);


    // ============================================================
    // LOG
    // ============================================================

    console.log(
      '============================================'
    );

    console.log(
      '🎉 COMMISSION RELEASE EMAIL SENT'
    );

    console.log(
      'Agent:',
      agentName
    );

    console.log(
      'Voucher:',
      voucherNo
    );

    console.log(
      'Sale ID:',
      saleId
    );

    console.log(
      'Amount:',
      formattedAmount
    );

    console.log(
      'Company Logo:',
      inlineImages.companyLogo
        ? 'YES'
        : 'NO'
    );

    console.log(
      'Agent Picture:',
      inlineImages.agentProfile
        ? 'YES'
        : 'NO'
    );

    console.log(
      'Scroll Arrow:',
      inlineImages.scrollArrow
        ? 'YES'
        : 'NO'
    );

    console.log(
      'PDF Attachments:',
      attachments.length
    );

    console.log(
      '============================================'
    );


    // ============================================================
    // SUCCESS
    // ============================================================

    return {

      success: true,

      recipient: recipient,

      agent: agentName,

      voucherNo: voucherNo,

      saleId: saleId,

      amount: amount,

      attachments:
        attachments.length,

      hasCompanyLogo:
        !!inlineImages.companyLogo,

      hasAgentPicture:
        !!inlineImages.agentProfile,

      hasScrollArrow:
        !!inlineImages.scrollArrow

    };


  } catch (error) {

    console.error(
      'Failed to send commission release email:',
      error
    );

    return {

      success: false,

      error:
        error &&
        error.message
          ? error.message
          : String(error)

    };

  }

}


// ============================================================
// AGENT PORTAL PROFILE PICTURE
// Gets the Sales Agent picture from the same source used
// by the Agent Portal.
//
// Agent Portal source:
// Form Responses <YEAR>
// Agent name  = column I  (index 8)
// Agent picture = column X (index 23)
// ============================================================


function getAgentPortalPicture_(agentName, saleYear) {
  try {
    const wantedName = resolveCanonicalAgentName_(String(agentName || '').trim());//String(agentName || '').trim();

    if (!wantedName) {
      return '';
    }

    const ss = getSpreadsheetById_(AGENT_PORTAL_SALES_SHEET_ID);

    // First try the exact Sale Year from Commission Release History.
    const yearsToCheck = [];

    if (saleYear) {
      yearsToCheck.push(String(saleYear));
    }

    // Also check current year as fallback.
    const currentYear = String(new Date().getFullYear());

    if (yearsToCheck.indexOf(currentYear) === -1) {
      yearsToCheck.push(currentYear);
    }

    // Add previous years as fallback.
    for (let y = parseInt(currentYear, 10) - 1; y >= 2020; y--) {
      if (yearsToCheck.indexOf(String(y)) === -1) {
        yearsToCheck.push(String(y));
      }
    }

    for (const year of yearsToCheck) {

      const sheetName = "Form Responses " + year;
      const sh = ss.getSheetByName(sheetName);

      if (!sh || sh.getLastRow() < 2) {
        continue;
      }

      const rows = sh.getDataRange().getValues();

      // Agent Portal structure:
      // I = Sales Agent
      // X = Agent Picture
      for (let i = 1; i < rows.length; i++) {

        const row = rows[i];

        const rowAgent = resolveCanonicalAgentName_(String(row[8] || '').trim());//String(row[8] || '').trim();

        if (!rowAgent) {
          continue;
        }

        if (normalizeAgentNameForEmail_(rowAgent) ===
            normalizeAgentNameForEmail_(wantedName)) {

          const picture = String(row[23] || '').trim();

          if (picture) {
            return picture;
          }
        }
      }
    }

    return '';

  } catch (error) {

    console.error(
      'getAgentPortalPicture_ failed:',
      error.toString()
    );

    return '';
  }
}


// Normalize names for matching.
function normalizeAgentNameForEmail_(value) {

  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ');
}


// ============================================================
// FETCH AGENT IMAGE AS INLINE EMAIL IMAGE
// ============================================================

function getAgentPictureBlobForEmail_(agentName, saleYear) {

  try {

    const pictureUrl =
      getAgentPortalPicture_(agentName, saleYear);

    if (!pictureUrl) {
      return null;
    }

    console.log(
      'Agent Portal picture found for ' +
      agentName +
      ': ' +
      pictureUrl
    );

    let url = pictureUrl;

    // Handle Google Drive file URLs when applicable.
    const driveMatch =
      url.match(/[-\w]{25,}/);

    if (
      url.indexOf('drive.google.com') !== -1 &&
      driveMatch
    ) {
      try {

        const fileId = driveMatch[0];

        const file =
          DriveApp.getFileById(fileId);

        return file
          .getBlob()
          .setName('agent-profile');

      } catch (driveError) {

        console.warn(
          'Could not load Drive image:',
          driveError.toString()
        );
      }
    }

    // Normal URL image.
    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true
    });

    const code = response.getResponseCode();

    if (code >= 200 && code < 300) {

      const blob = response.getBlob();

      return blob.setName('agent-profile');

    }

    console.warn(
      'Agent picture HTTP error: ' + code
    );

    return null;

  } catch (error) {

    console.error(
      'getAgentPictureBlobForEmail_ failed:',
      error.toString()
    );

    return null;
  }
}





// ── DIAGNOSTIC: run this second, after the first succeeds ──
function testEmailWithPdf() {
  const slipData = {
    releaseDateFmt: 'Aug 27, 2026',
    smName: 'Test Agent',
    tsp: 1000000,
    overallRate: 5,
    buyer: 'Test Buyer',
    projectName: 'Test Project',
    unitId: 'BLK 1 LOT 1',
    lines: [
      { position: 'SA', particulars: 'Test Agent', rate: 5, gross: 50000, wht: 5000, net: 45000 }
    ]
  };

  let pdfAttachments = [];
  try {
    const pdfBlob = generateCommissionSlipPdfBlob_(slipData);
    pdfAttachments.push({
      filename: 'Test-Commission-Slip.pdf',
      content: Utilities.base64Encode(pdfBlob.getBytes())
    });
  } catch (e) {
    Logger.log('PDF step failed: ' + e.message);
  }

  const result = sendReleaseCongratulationsEmail({
    salesAgent: 'Test Agent',
    voucherNo: 'TEST-001',
    saleId: 'TEST-SALE',
    saleYear: '2026',
    developer: 'Test Dev',
    buyer: 'Test Buyer',
    project: 'Test Project',
    unitId: 'BLK 1 LOT 1',
    totalNetReleased: 45000,
    pdfs: pdfAttachments
  });

  Logger.log('Email result: ' + JSON.stringify(result));
}


// ── ACKNOWLEDGE LINK HELPERS ──
function getWebAppUrl_() {
  return ScriptApp.getService().getUrl();
}

function getAckSecret_() {
  const secret = PropertiesService.getScriptProperties().getProperty('ACK_SECRET');
  if (!secret) {
    throw new Error('ACK_SECRET is not set in Script Properties. Add it under Project Settings.');
  }
  return secret;
}

function generateAckToken_(rowNumber, voucherNo, recipientName, recipientPosition) {
  const secret = getAckSecret_();
  const raw = rowNumber + '|' + voucherNo + '|' + String(recipientName || '').trim() + '|' + String(recipientPosition || '').toUpperCase().trim();
  const sigBytes = Utilities.computeHmacSha256Signature(raw, secret);
  return sigBytes.map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('');
}

function verifyAckToken_(rowNumber, voucherNo, recipientName, recipientPosition, token) {
  return generateAckToken_(rowNumber, voucherNo, recipientName, recipientPosition) === token;
}

// ── 1x1 transparent GIF used for email open tracking ──
const TRACKING_PIXEL_GIF_BASE64 =
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEKAAAALAAAAAABAAEAAAICTAEAOw==';

// ── OPEN TRACKING TOKEN HELPERS ──
// Uses the same ACK_SECRET as the acknowledgement system, but signs the
// recipient identity too, so an open can only be attributed to the
// recipient/position encoded into that specific email.
function generateOpenToken_(rowNumber, voucherNo, recipientName, recipientPosition) {
  const secret = getAckSecret_();
  const raw =
    'open|' +
    rowNumber + '|' +
    voucherNo + '|' +
    String(recipientName || '').trim() + '|' +
    String(recipientPosition || '').toUpperCase().trim();

  const sigBytes = Utilities.computeHmacSha256Signature(raw, secret);

  return sigBytes
    .map(b => ('0' + (b & 0xFF).toString(16)).slice(-2))
    .join('');
}

function verifyOpenToken_(rowNumber, voucherNo, recipientName, recipientPosition, token) {
  return generateOpenToken_(
    rowNumber,
    voucherNo,
    recipientName,
    recipientPosition
  ) === token;
}

// ── Add "Opened" / "First Opened At" columns to Commission Release History ──
function ensureReleaseHistoryOpenColumns_() {
  const sh = getReleaseHistorySheet_();

  let headers = sh
    .getRange(1, 1, 1, sh.getLastColumn())
    .getValues()[0]
    .map(h => String(h || '').trim());

  if (headers.indexOf('Opened') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('Opened');
  }

  headers = sh
    .getRange(1, 1, 1, sh.getLastColumn())
    .getValues()[0]
    .map(h => String(h || '').trim());

  if (headers.indexOf('First Opened At') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('First Opened At');
  }
}

// ── Add "Acknowledged" / "Acknowledged At" columns to Commission Release History ──
function ensureReleaseHistoryAcknowledgeColumns_() {
  const sh = getReleaseHistorySheet_();
  let headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(h => String(h || '').trim());
  if (headers.indexOf('Acknowledged') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('Acknowledged');
  }
  headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(h => String(h || '').trim());
  if (headers.indexOf('Acknowledged At') === -1) {
    sh.getRange(1, sh.getLastColumn() + 1).setValue('Acknowledged At');
  }
}




// ── Handles a request from the invisible email tracking pixel ──
function handleTrackOpenRequest_(params) {
  try {
    const rowNumber = parseInt(params.row, 10);
    const voucherNo = String(params.voucher || '').trim();
    const recipientName = String(params.name || '').trim();
    const recipientPosition = String(params.position || '').toUpperCase().trim();
    const token = String(params.token || '').trim();

    if (
      rowNumber &&
      voucherNo &&
      recipientName &&
      recipientPosition &&
      token &&
      verifyOpenToken_(
        rowNumber,
        voucherNo,
        recipientName,
        recipientPosition,
        token
      )
    ) {
      recordEmailOpen_(
        rowNumber,
        voucherNo,
        recipientName,
        recipientPosition
      );
    }
  } catch (err) {
    // Open tracking must never prevent the image response from being returned.
    console.error('handleTrackOpenRequest_:', err.toString());
  }

  const gifBytes = Utilities.base64Decode(TRACKING_PIXEL_GIF_BASE64);

  return Utilities.newBlob(
    gifBytes,
    'image/gif',
    'pixel.gif'
  );
}


function recordEmailOpen_(rowNumber, voucherNo, recipientName, recipientPosition) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    ensureReleaseHistoryOpenColumns_();

  const sh = getReleaseHistorySheet_();

  const headers = sh
    .getRange(1, 1, 1, sh.getLastColumn())
    .getValues()[0]
    .map(h => String(h || '').trim());

  const lastRow = sh.getLastRow();

  if (rowNumber < 2 || rowNumber > lastRow) return;

  const getCell = name => {
    const i = headers.indexOf(name);
    return i > -1
      ? sh.getRange(rowNumber, i + 1).getValue()
      : '';
  };

  // Confirm that the pixel URL still points to the same voucher.
  if (
    String(getCell('Voucher No.') || '').trim() !== voucherNo
  ) {
    return;
  }

  const breakdownIdx = headers.indexOf('Breakdown JSON');

  if (breakdownIdx < 0) return;

  let lines = [];

  try {
    lines = JSON.parse(
      String(
        sh.getRange(rowNumber, breakdownIdx + 1).getValue() || '[]'
      )
    );
  } catch (e) {
    console.error('recordEmailOpen_ JSON parse error:', e.toString());
    return;
  }

  if (!Array.isArray(lines)) lines = [];

  const salesAgent = String(getCell('Sales Agent') || '').trim();
  const targetNameKey = normalizeAgentKey_(recipientName);
  const now = new Date();

  const isRecipientInLine = function(line) {
    if (!line) return false;

    const position =
      String(line.position || '').toUpperCase().trim();

    if (position !== recipientPosition) return false;

    // SA uses the Sales Agent column as the recipient identity.
    // Other positions use the name/particulars stored in the breakdown line.
    const rawName =
      position === 'SA'
        ? salesAgent
        : String((line.name || line.particulars) || '').trim();

    if (!rawName) return false;

    if (
      normalizeAgentKey_(rawName) === targetNameKey
    ) {
      return true;
    }

    // Preserve the same canonical-name behavior used elsewhere in the CMS.
    let canonicalNames = [];

    try {
      canonicalNames =
        resolveCanonicalAgentNames_(rawName) || [];
    } catch (e) {
      canonicalNames = [];
    }

    return canonicalNames.some(function(n) {
      return normalizeAgentKey_(n) === targetNameKey;
    });
  };

  let matched = false;

  lines = lines.map(function(line) {
    if (!isRecipientInLine(line)) return line;

    matched = true;

    // First-open timestamp is permanent.
    if (!line.openedAt) {
      line.openedAt = now;
    }

    line.opened = true;
    line.lastOpenedAt = now;
    line.openCount =
      (parseInt(line.openCount, 10) || 0) + 1;

    return line;
  });

  if (!matched) return;

  // Save the updated data back into the SAME Breakdown JSON cell.
  sh.getRange(
    rowNumber,
    breakdownIdx + 1
  ).setValue(JSON.stringify(lines));

  // Row-level rollup follows the same Yes / Partial / No pattern
  // as Acknowledged. FUNDS/company-only lines are ignored.
  const relevantLines = lines.filter(function(line) {
    if (!line) return false;

    const position =
      String(line.position || '').toUpperCase().trim();

    if (position === 'FUNDS') return false;

    if (
      DRIVE_SAVE_POSITIONS.indexOf(position) === -1 &&
      position !== 'SA'
    ) {
      return false;
    }

    const rawName =
      position === 'SA'
        ? salesAgent
        : String((line.name || line.particulars) || '').trim();

    return !!rawName;
  });

  const allOpened =
    relevantLines.length > 0 &&
    relevantLines.every(function(line) {
      return line.opened === true;
    });

  const someOpened =
    relevantLines.some(function(line) {
      return line.opened === true;
    });

  const openedColIdx =
    headers.indexOf('Opened');

  const firstOpenedAtColIdx =
    headers.indexOf('First Opened At');

  if (openedColIdx > -1) {
    sh.getRange(
      rowNumber,
      openedColIdx + 1
    ).setValue(
      allOpened
        ? 'Yes'
        : (someOpened ? 'Partial' : 'No')
    );
  }

  // Row-level "First Opened At" is only written once.
  if (
    firstOpenedAtColIdx > -1 &&
    !getCell('First Opened At')
  ) {
    sh.getRange(
      rowNumber,
      firstOpenedAtColIdx + 1
    ).setValue(now);
  }

    bumpReleaseHistoryVersion_();
  } finally {
    lock.releaseLock();
  }
}

// ── Handles a click on the "I Acknowledge" button in the email ──
function handleAcknowledgeRequest_(params) {
  const rowNumber = parseInt(params.row, 10);
  const voucherNo = String(params.voucher || '').trim();
  const recipientName = String(params.name || '').trim();
  const recipientPosition = String(params.position || '').toUpperCase().trim();
  const token = String(params.token || '').trim();

  const renderPage = (title, message, ok) => HtmlService.createHtmlOutput(
    `<html><body style="font-family:Arial,sans-serif;text-align:center;padding:60px 20px;">
       <h2 style="color:${ok ? '#0B7A53' : '#c0392b'};">${title}</h2>
       <p style="color:#555;font-size:15px;">${message}</p>
     </body></html>`
  ).setTitle(title);

  if (!rowNumber || !voucherNo || !recipientName || !recipientPosition || !token) {
    return renderPage(
      'Invalid Link',
      'This acknowledgement link is missing required recipient information.',
      false
    );
  }

  // The token still contains the actual recipient who received the email.
  // This prevents somebody from changing the URL to acknowledge another
  // position/person while the acknowledgement itself remains ONE per
  // breakdown object/position.
  if (!verifyAckToken_(rowNumber, voucherNo, recipientName, recipientPosition, token)) {
    return renderPage(
      'Invalid or Expired Link',
      'This acknowledgement link could not be verified.',
      false
    );
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    ensureReleaseHistoryAcknowledgeColumns_();

    const sh = getReleaseHistorySheet_();
    const headers = sh
      .getRange(1, 1, 1, sh.getLastColumn())
      .getValues()[0]
      .map(h => String(h || '').trim());

    const lastRow = sh.getLastRow();

    if (rowNumber < 2 || rowNumber > lastRow) {
      return renderPage(
        'Invalid Link',
        'This link no longer matches any record.',
        false
      );
    }

    const getCell = name => {
      const i = headers.indexOf(name);
      return i > -1 ? sh.getRange(rowNumber, i + 1).getValue() : '';
    };

    // Confirm the link still points to the same release.
    if (String(getCell('Voucher No.') || '').trim() !== voucherNo) {
      return renderPage(
        'Invalid Link',
        'This link no longer matches any record.',
        false
      );
    }

    // Only Released records may be acknowledged.
    if (String(getCell('Status') || '').trim().toLowerCase() !== 'released') {
      return renderPage(
        'Acknowledgement Unavailable',
        'This commission release is no longer released. The acknowledgement link is no longer valid.',
        false
      );
    }

    const breakdownIdx = headers.indexOf('Breakdown JSON');
    if (breakdownIdx < 0) {
      return renderPage(
        'Error',
        'Breakdown JSON column was not found.',
        false
      );
    }

    let lines = [];
    try {
      lines = JSON.parse(
        String(sh.getRange(rowNumber, breakdownIdx + 1).getValue() || '[]')
      );
    } catch (e) {
      return renderPage(
        'Error',
        'The breakdown data could not be read.',
        false
      );
    }

    if (!Array.isArray(lines)) lines = [];

    const salesAgent = String(getCell('Sales Agent') || '').trim();
    const targetNameKey = normalizeAgentKey_(recipientName);

    // ============================================================
    // ONE ACKNOWLEDGEMENT PER BREAKDOWN OBJECT / POSITION
    //
    // Example:
    //   { position: 'FOUNDER', name: 'Kurt / Gerald', ... }
    //
    // Both Kurt and Gerald receive an email for this same FOUNDER
    // object. Either one clicking the button sets:
    //   acknowledged: true
    //   acknowledgedBy: <person who clicked>
    //   acknowledgedAt: <timestamp>
    //
    // We do NOT create acknowledgedRecipients anymore.
    // ============================================================
    let matchedLineCount = 0;
    let alreadyAckedLineCount = 0;
    let acknowledgedNow = false;
    const ackTime = new Date();

    const isRecipientInLine = function(line) {
      if (!line) return false;

      const position = String(line.position || '').toUpperCase().trim();
      if (position !== recipientPosition) return false;

      // SA uses the Sales Agent column as the recipient identity.
      const rawName = position === 'SA'
        ? salesAgent
        : String((line.name || line.particulars) || '').trim();

      if (!rawName) return false;

      // First try the exact normalized value.
      if (normalizeAgentKey_(rawName) === targetNameKey) return true;

      // Joint names such as "Kurt/Gerald" are resolved to their
      // individual canonical names. This is what allows either person
      // to acknowledge the ONE FOUNDER/COFOUNDER object.
      let canonicalNames = [];
      try {
        canonicalNames = resolveCanonicalAgentNames_(rawName) || [];
      } catch (e) {
        canonicalNames = [];
      }

      return canonicalNames.some(function(name) {
        return normalizeAgentKey_(name) === targetNameKey;
      });
    };

    lines = lines.map(function(line) {
      if (!isRecipientInLine(line)) return line;

      matchedLineCount++;

      // IMPORTANT: acknowledgement belongs directly to this breakdown
      // object, NOT to an individual-recipient map.
      if (line.acknowledged === true) {
        alreadyAckedLineCount++;
        return line;
      }

      line.acknowledged = true;
      line.acknowledgedBy = recipientName;
      line.acknowledgedAt = ackTime;
      acknowledgedNow = true;

      return line;
    });

    if (matchedLineCount === 0) {
      return renderPage(
        'Invalid Link',
        'This acknowledgement link does not match a recipient on this release.',
        false
      );
    }

    // Save the updated breakdown JSON.
    sh.getRange(rowNumber, breakdownIdx + 1).setValue(JSON.stringify(lines));

    // ============================================================
    // UPDATE ROW-LEVEL ACKNOWLEDGEMENT STATUS
    //
    // FUNDS / company-only lines are ignored.
    // A joint object such as FOUNDER = Kurt/Gerald counts as ONE
    // acknowledgement. If either Kurt OR Gerald clicks, that object
    // is acknowledged.
    // ============================================================
    const acknowledgementLines = lines.filter(function(line) {
      if (!line) return false;

      const position = String(line.position || '').toUpperCase().trim();
      if (position === 'FUNDS') return false;
      if (DRIVE_SAVE_POSITIONS.indexOf(position) === -1 && position !== 'SA') {
        return false;
      }

      const rawName = position === 'SA'
        ? salesAgent
        : String((line.name || line.particulars) || '').trim();

      return !!rawName;
    });

    const allAcked =
      acknowledgementLines.length > 0 &&
      acknowledgementLines.every(function(line) {
        return line.acknowledged === true;
      });

    const someAcked = acknowledgementLines.some(function(line) {
      return line.acknowledged === true;
    });

    const ackColIdx = headers.indexOf('Acknowledged');
    const ackAtColIdx = headers.indexOf('Acknowledged At');

    if (ackColIdx > -1) {
      sh.getRange(rowNumber, ackColIdx + 1).setValue(
        allAcked ? 'Yes' : (someAcked ? 'Partial' : 'No')
      );
    }

    // Keep the latest acknowledgement time in the row-level column.
    if (ackAtColIdx > -1 && (acknowledgedNow || alreadyAckedLineCount > 0)) {
      sh.getRange(rowNumber, ackAtColIdx + 1).setValue(ackTime);
    }

    bumpReleaseHistoryVersion_();

    if (!acknowledgedNow && alreadyAckedLineCount === matchedLineCount) {
      return renderPage(
        'Already Acknowledged',
        'This ' + recipientPosition + ' commission acknowledgement was already recorded by ' +
          String(lines.find(isRecipientInLine).acknowledgedBy || 'another recipient') + '.',
        true
      );
    }

    return renderPage(
      'Thank You!',
      'Your acknowledgement has been recorded for the ' +
        recipientPosition + ' commission release.',
      true
    );

  } catch (err) {
    console.error(
      'handleAcknowledgeRequest_:',
      err.toString()
    );

    return renderPage(
      'Error',
      'Something went wrong recording your acknowledgement. Please contact the office.',
      false
    );
  } finally {
    lock.releaseLock();
  }
}


