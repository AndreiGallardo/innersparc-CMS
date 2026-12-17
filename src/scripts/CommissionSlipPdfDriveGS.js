// ============================================================
// CommissionSlipPdfDriveGS.gs — Commission Slip PDF & Drive Archive
// ============================================================

function escSlip_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function fmtSlip_(v) {
  const n = parseFloat(v) || 0;
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// data: { releaseDateFmt, smName, tsp, overallRate, buyer, projectName, unitId, lines[] }
// function buildCommissionSlipHtml_(data) {
//   const lines = Array.isArray(data.lines) ? data.lines : [];

//   const rowsHtml = lines.length ? lines.map(l => {
//     const gross = parseFloat(l.gross) || 0;
//     const vat = parseFloat(l.vat) || 0;
//     const wht = parseFloat(l.wht) || 0;
//     const net = parseFloat(l.net) || 0;
//     const rate = parseFloat(l.rate) || 0;
//     return `<tr>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;">${escSlip_(l.position) || '—'}</td>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;">${escSlip_(l.particulars) || '—'}</td>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">${rate.toFixed(2)}%</td>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(gross)}</td>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(vat)}</td>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(wht)}</td>
//       <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(net)}</td>
//     </tr>`;
//   }).join('') : `<tr><td colspan="7" style="padding:14px 6px;text-align:center;font-style:italic;color:#666;border:1px solid #cfd3e8;">No breakdown lines added</td></tr>`;

//   const totalRate = lines.reduce((s, l) => s + (parseFloat(l.rate) || 0), 0);
//   const totalGross = lines.reduce((s, l) => s + (parseFloat(l.gross) || 0), 0);
//   const totalVat = lines.reduce((s, l) => s + (parseFloat(l.vat) || 0), 0);
//   const totalWht = lines.reduce((s, l) => s + (parseFloat(l.wht) || 0), 0);
//   const totalNet = lines.reduce((s, l) => s + (parseFloat(l.net) || 0), 0);

//   return `<html><body style="margin:0;padding:0;">
//   <div style="background:#f2f2f2;border:6px solid #222689;border-radius:14px;
//       padding:30px 38px 26px;width:700px;margin:0 auto;color:#111;
//       font-family:Arial,Helvetica,sans-serif;">

//     <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
//       <tr>
//         <td style="width:168px;vertical-align:top;"><img src="${SLIP_LOGO_SRC}" width="150"/></td>
//         <td style="text-align:center;vertical-align:top;">
//           <div style="font-size:20px;font-weight:bold;font-style:italic;color:#222689;">Inner SPARC Realty Corporation</div>
//           <div style="font-size:11px;color:#222689;line-height:1.5;margin-top:4px;">
//             Main Office: Block 26 Lot 4 Phase 3 Avida Residences Sta. Catalina,<br/>
//             Salawag, Dasmariñas, Cavite 4114<br/>
//             63917-853-4875/63999-994-3304/(046)458 0706
//           </div>
//           <div style="font-size:11px;color:#222689;font-weight:bold;margin-top:4px;">
//             <img src="${SLIP_FB_ICON_SRC}" width="12" style="vertical-align:middle;margin-right:4px;"/>Inner SPARC Realty Services
//           </div>
//         </td>
//         <td style="width:168px;"></td>
//       </tr>
//     </table>

//     <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
//       <tr>
//         <td style="font-size:20px;font-weight:bold;color:#111;">Commission Slip</td>
//         <td style="text-align:right;font-size:13px;color:#111;">${escSlip_(data.releaseDateFmt)}</td>
//       </tr>
//     </table>

//     <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:14px;">
//       <tr>
//         <td style="padding:3px 0;"><b>${escSlip_(data.nameLabel || "Sale Agent's Name")}</b> &nbsp;${escSlip_(data.smName)}</td>
//         <td style="padding:3px 0;text-align:right;"><b>Total Contract Price</b> &nbsp;₱ ${fmtSlip_(data.tsp)}</td>
//       </tr>
//       <tr>
//         <td style="padding:3px 0;"><b>Buyer's Name</b> &nbsp;${escSlip_(data.buyer)}</td>
//         <td style="padding:3px 0;text-align:right;"><b>Commission Rate</b> &nbsp;${totalRate.toFixed(2)}%</td>
//       </tr>
//       <tr><td style="padding:3px 0;"><b>Project's Name</b> &nbsp;${escSlip_(data.projectName)}</td><td></td></tr>
//       <tr><td style="padding:3px 0;"><b>Unit ID</b> &nbsp;${escSlip_(data.unitId)}</td><td></td></tr>
//     </table>

//     <div style="font-size:12.5px;text-align:center;margin:10px 0;">In payment of the following commissions:</div>

//     <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:4px;">
//       <tr>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:left;">Position</th>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:left;">Particulars</th>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:right;">Commission Rate</th>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:right;">Gross Commission</th>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:right;">VAT Share</th>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:right;">Withholding Tax</th>
//         <th style="background:#222689;color:#fff;padding:7px 8px;border:1px solid #222689;text-align:right;">Net Commission</th>
//       </tr>
//       ${rowsHtml}
//       <tr style="background:#e8e9f8;font-weight:bold;">
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;">Total</td>
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;"></td>
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">${totalRate.toFixed(2)}%</td>
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(totalGross)}</td>
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(totalVat)}</td>
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(totalWht)}</td>
//         <td style="padding:6px 8px;border:1px solid #cfd3e8;text-align:right;">₱ ${fmtSlip_(totalNet)}</td>
//       </tr>
//     </table>

//     <table style="width:100%;border-collapse:collapse;margin-top:34px;font-size:11.5px;">
//       <tr>
//         <td style="width:50%;text-align:center;vertical-align:bottom;">
//           <div>Prepared by:</div>
//           <div style="border-bottom:1px solid #000;height:34px;"><img src="${SLIP_SIG_PREPARED_SRC}" height="26" style="display:block;margin:0 auto;"/></div>
//           <div style="font-weight:bold;margin-top:4px;">Sheila Mae F. Fajutagana</div>
//           <div style="font-style:italic;font-size:10.5px;">Accounting Staff</div>
//         </td>
//         <td style="width:50%;text-align:center;vertical-align:bottom;">
//           <div>Checked by:</div>
//           <div style="border-bottom:1px solid #000;height:34px;"><img src="${SLIP_SIG_CHECKED_SRC}" height="26" style="display:block;margin:0 auto;"/></div>
//           <div style="font-weight:bold;margin-top:4px;">Gabriel V. Libacao Jr.</div>
//           <div style="font-style:italic;font-size:10.5px;">Chief Executive Officer</div>
//         </td>
//       </tr>
//     </table>

//     <table style="margin-top:26px;font-size:11.5px;max-width:400px;">
//       <tr><td style="white-space:nowrap;padding-right:6px;">Received by:</td><td style="border-bottom:1px solid #000;width:250px;">&nbsp;</td></tr>
//       <tr><td></td><td style="text-align:center;font-style:italic;">Signature over printed Name</td></tr>
//     </table>

//     <div style="margin-top:24px;text-align:center;font-size:11px;color:#222689;font-style:italic;line-height:1.6;">
//       Thank you for your trust and confidence with our business.<br/>
//       Looking forward for more future business with you.
//     </div>
//   </div>
//   </body></html>`;
// }

function buildCommissionSlipHtml_(data) {
  const lines = Array.isArray(data.lines) ? data.lines : [];

  const rawReleaseDate = data.releaseDate || data.releaseDateFmt || '';

  let pdfReleaseDate = '—';

  if (rawReleaseDate) {
    let dateObj;

    // If releaseDate is YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(rawReleaseDate))) {
      const parts = String(rawReleaseDate).split('-');

      dateObj = new Date(
        Number(parts[0]),
        Number(parts[1]) - 1,
        Number(parts[2])
      );
    } else {
      // Handles values like:
      // Tue Sep 15 2026 00:00:00 GMT+0800 (Philippine Standard Time)
      dateObj = new Date(rawReleaseDate);
    }

    if (!isNaN(dateObj.getTime())) {
      pdfReleaseDate = Utilities.formatDate(
        dateObj,
        Session.getScriptTimeZone(),
        'MMM dd, yyyy'
      );
    }
  }

  const rowsHtml = lines.length
    ? lines.map(l => {
        const gross = parseFloat(l.gross) || 0;
        const vat = parseFloat(l.vat) || 0;
        const wht = parseFloat(l.wht) || 0;
        const net = parseFloat(l.net) || 0;
        const rate = parseFloat(l.rate) || 0;

        return `
          <tr>
            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:left;
              vertical-align:middle;
            ">${escSlip_(l.position) || '—'}</td>

            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:left;
              vertical-align:middle;
            ">${escSlip_(l.particulars) || '—'}</td>

            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:right;
              vertical-align:middle;
              font-variant-numeric:tabular-nums;
            ">${rate.toFixed(2)}%</td>

            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:right;
              vertical-align:middle;
              font-variant-numeric:tabular-nums;
            ">₱ ${fmtSlip_(gross)}</td>

            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:right;
              vertical-align:middle;
              font-variant-numeric:tabular-nums;
            ">₱ ${fmtSlip_(vat)}</td>

            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:right;
              vertical-align:middle;
              font-variant-numeric:tabular-nums;
            ">₱ ${fmtSlip_(wht)}</td>

            <td style="
              padding:6px 8px;
              border:1px solid #cfd3e8;
              text-align:right;
              vertical-align:middle;
              font-variant-numeric:tabular-nums;
            ">₱ ${fmtSlip_(net)}</td>
          </tr>
        `;
      }).join('')
    : `
        <tr>
          <td colspan="7" style="
            padding:14px 6px;
            text-align:center;
            font-style:italic;
            color:#666;
            border:1px solid #cfd3e8;
          ">
            No breakdown lines added
          </td>
        </tr>
      `;

  const totalRate = lines.reduce(
    (sum, l) => sum + (parseFloat(l.rate) || 0),
    0
  );

  const totalGross = lines.reduce(
    (sum, l) => sum + (parseFloat(l.gross) || 0),
    0
  );

  const totalVat = lines.reduce(
    (sum, l) => sum + (parseFloat(l.vat) || 0),
    0
  );

  const totalWht = lines.reduce(
    (sum, l) => sum + (parseFloat(l.wht) || 0),
    0
  );

  const totalNet = lines.reduce(
    (sum, l) => sum + (parseFloat(l.net) || 0),
    0
  );

  return `
  <!DOCTYPE html>
  <html>
  <head>
  <meta charset="UTF-8">

  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }

    html,
    body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: #ffffff;
    }

    body {
      font-family:
        "Century Gothic",
        "CenturyGothic",
        "Apple Gothic",
        AppleGothic,
        "Jost",
        Arial,
        Helvetica,
        sans-serif;
      color: #111;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .crt-pdf-page {
      width: 100%;
      box-sizing: border-box;
      padding: 18px 0 0 0;
    }

    .crt-document {
      box-sizing: border-box;
      width: 760px;
      margin: 0 auto;
      padding: 30px 38px 26px;

      background: #f2f2f2;

      border: 6px solid #222689;
      border-radius: 14px;

      color: #111;

      font-family:
        "Century Gothic",
        "CenturyGothic",
        "Apple Gothic",
        AppleGothic,
        "Jost",
        Arial,
        Helvetica,
        sans-serif;
    }

    .crt-doc-header {
      text-align: center;
      margin-bottom: 14px;
      position: relative;
      min-height: 105px;
    }

    .crt-doc-logo {
      width: 168px;
      height: auto;
      object-fit: contain;
      display: block;

      position: absolute;
      left: 0;
      top: 6px;
    }

    .crt-doc-header h2 {
      margin: 0 0 4px 0;
      padding: 0;

      font-size: 20px;
      line-height: 1.2;
      font-weight: 800;
      font-style: italic;
      letter-spacing: .2px;

      color: #222689;
    }

    .crt-doc-header p {
      margin: 0;
      padding: 0;

      font-size: 11px;
      line-height: 1.5;

      color: #222689;
    }

    .crt-doc-header p.crt-doc-services {
      margin-top: 4px;

      font-weight: 700;
    }

    .crt-doc-fb {
      width: 12px;
      height: 12px;
      object-fit: contain;

      vertical-align: middle;
      margin-right: 4px;
    }

    .crt-doc-title-row {
      width: 100%;
      box-sizing: border-box;

      display: table;
      table-layout: fixed;

      padding: 10px 0 4px;
      margin-bottom: 14px;
    }

    .crt-doc-title-left {
      display: table-cell;
      width: 60%;
      vertical-align: baseline;
    }

    .crt-doc-title-right {
      display: table-cell;
      width: 40%;
      vertical-align: baseline;
      text-align: right;
    }

    .crt-doc-title-row h3 {
      margin: 0;
      padding: 0;

      font-size: 20px;
      line-height: 1.2;
      font-weight: 700;
      letter-spacing: .2px;

      color: #111;
    }

    .crt-doc-title-date {
      font-size: 13px;
      color: #111;
    }

    .crt-doc-details-grid {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0 6px;
      table-layout: fixed;

      font-size: 12.5px;

      margin-bottom: 14px;
    }

    .crt-doc-details-grid td {
      padding: 0;
      vertical-align: top;
    }

    .crt-detail-left {
      width: 55%;
      text-align: left;
    }

    .crt-detail-right {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .crt-detail-label {
      font-weight: 700;
      white-space: nowrap;
    }

    .crt-detail-value {
      font-weight: 400;
    }

    .crt-doc-payment-label {
      font-size: 12.5px;
      font-weight: 400;

      margin: 10px 0 10px;

      text-align: center;
    }

    .crt-breakdown-table {
      width: 100%;
      border-collapse: collapse;

      margin-bottom: 4px;

      font-size: 11.5px;
      table-layout: auto;
    }

    .crt-breakdown-table th {
      background: #222689;
      color: #fff;

      text-align: left;

      padding: 7px 8px;

      font-size: 11px;
      line-height: 1.2;

      font-weight: 700;

      border: 1px solid #222689;

      text-transform: none;
      letter-spacing: 0;
    }

    .crt-breakdown-table th.crt-amt-col {
      text-align: right;
    }

    .crt-breakdown-table td {
      padding: 6px 8px;

      border: 1px solid #cfd3e8;

      line-height: 1.25;
    }

    .crt-breakdown-table td.crt-amt {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .crt-breakdown-table tbody tr:nth-child(odd) {
      background: #f5f6fb;
    }

    .crt-breakdown-table tr.crt-row-total td {
      font-weight: 700;
      background: #e8e9f8;
    }

    .crt-doc-signatures {
      width: 100%;
      border-collapse: separate;
      border-spacing: 18px 0;

      margin-top: 34px;

      font-size: 11.5px;
    }

    .crt-doc-signatures td {
      width: 50%;
      padding: 0;

      text-align: center;
      vertical-align: bottom;
    }

    .crt-sig-label {
      text-align: left;
      margin-bottom: 0;

      white-space: nowrap;
    }

    .crt-sig-line {
      position: relative;

      height: 34px;

      border-bottom: 1px solid #000;
    }

    .crt-sig-img {
      position: absolute;

      left: 50%;
      bottom: -2px;

      transform: translateX(-50%);

      height: 26px;
      width: auto;

      max-width: 144px;

      object-fit: contain;
    }

    .crt-sig-name {
      text-align: center;

      font-weight: 700;

      margin-top: 4px;
    }

    .crt-sig-role {
      text-align: center;

      color: #333;

      font-size: 10.5px;
      font-style: italic;

      margin-top: 1px;
    }

    .crt-doc-received {
      margin-top: 26px;

      font-size: 11.5px;

      width: 400px;
      max-width: 400px;
    }

    .crt-received-table {
      width: 100%;
      border-collapse: collapse;
    }

    .crt-received-label {
      width: 75px;

      padding: 0 6px 0 0;

      vertical-align: bottom;

      white-space: nowrap;
    }

    .crt-received-line {
      height: 22px;

      border-bottom: 1px solid #000;
    }

    .crt-received-caption {
      text-align: center;

      padding-top: 2px;

      font-style: italic;
    }

    .crt-doc-footer {
      margin-top: 24px;

      text-align: center;

      font-size: 11px;

      color: #222689;

      line-height: 1.6;

      font-style: italic;
    }
  </style>
  </head>

  <body>

  <div class="crt-pdf-page">

    <div class="crt-document">

      <!-- HEADER -->
      <div class="crt-doc-header">

        <img
          class="crt-doc-logo"
          src="${SLIP_LOGO_SRC}"
          alt="Inner SPARC logo"
        />

        <h2>Inner SPARC Realty Corporation</h2>

        <p>
          Main Office: Block 26 Lot 4 Phase 3 Avida Residences Sta. Catalina,<br/>
          Salawag, Dasmariñas, Cavite 4114
        </p>

        <p>
          63917-853-4875/63999-994-3304/(046)458 0706
        </p>

        <p class="crt-doc-services">
          <img
            class="crt-doc-fb"
            src="${SLIP_FB_ICON_SRC}"
            alt="Facebook"
          />
          Inner SPARC Realty Services
        </p>

      </div>


      <!-- TITLE -->
      <div class="crt-doc-title-row">

        <div class="crt-doc-title-left">
          <h3>Commission Slip</h3>
        </div>

        <div class="crt-doc-title-right">
          <span class="crt-doc-title-date">
            ${escSlip_(pdfReleaseDate)}
          </span>
        </div>

      </div>


      <!-- DETAILS -->
      <table class="crt-doc-details-grid">

        <tr>
          <td class="crt-detail-left">

            <span class="crt-detail-label">
              ${escSlip_(data.nameLabel || "Sale Agent's Name")}
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ${escSlip_(data.smName)}
            </span>

          </td>

          <td class="crt-detail-right">

            <span class="crt-detail-label">
              Total Contract Price
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ₱ ${fmtSlip_(data.tsp)}
            </span>

          </td>
        </tr>


        <tr>
          <td class="crt-detail-left">

            <span class="crt-detail-label">
              Buyer's Name
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ${escSlip_(data.buyer)}
            </span>

          </td>

          <td class="crt-detail-right">

            <span class="crt-detail-label">
              Commission Rate
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ${totalRate.toFixed(2)}%
            </span>

          </td>
        </tr>


        <tr>
          <td class="crt-detail-left">

            <span class="crt-detail-label">
              Project's Name
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ${escSlip_(data.projectName)}
            </span>

          </td>

          <td class="crt-detail-right">
            <span class="crt-detail-label">
              Voucher No.
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ${escSlip_(data.voucherNo || '—')}
            </span>

          </td>
        </tr>


        <tr>
          <td class="crt-detail-left">

            <span class="crt-detail-label">
              Unit ID
            </span>

            &nbsp;

            <span class="crt-detail-value">
              ${escSlip_(data.unitId)}
            </span>

          </td>

          <td></td>
        </tr>

      </table>


      <!-- PAYMENT LABEL -->
      <div class="crt-doc-payment-label">
        In payment of the following commissions:
      </div>


      <!-- BREAKDOWN TABLE -->
      <table class="crt-breakdown-table">

        <thead>
          <tr>

            <th>
              Position
            </th>

            <th>
              Particulars
            </th>

            <th class="crt-amt-col">
              Commission Rate
            </th>

            <th class="crt-amt-col">
              Gross Commission
            </th>

            <th class="crt-amt-col">
              VAT Share
            </th>

            <th class="crt-amt-col">
              Withholding Tax
            </th>

            <th class="crt-amt-col">
              Net Commission
            </th>

          </tr>
        </thead>

        <tbody>

          ${rowsHtml}

          <tr class="crt-row-total">

            <td>
              Total
            </td>

            <td></td>

            <td class="crt-amt">
              ${totalRate.toFixed(2)}%
            </td>

            <td class="crt-amt">
              ₱ ${fmtSlip_(totalGross)}
            </td>

            <td class="crt-amt">
              ₱ ${fmtSlip_(totalVat)}
            </td>

            <td class="crt-amt">
              ₱ ${fmtSlip_(totalWht)}
            </td>

            <td class="crt-amt">
              ₱ ${fmtSlip_(totalNet)}
            </td>

          </tr>

        </tbody>

      </table>


      <!-- SIGNATURES -->
      <table class="crt-doc-signatures">

        <tr>

          <td>

            <div class="crt-sig-label">
              Prepared by:
            </div>

            <div class="crt-sig-line">

              <img
                class="crt-sig-img"
                src="${SLIP_SIG_PREPARED_SRC}"
                alt="Prepared signature"
              />

            </div>

            <div class="crt-sig-name">
              Sheila Mae F. Fajutagana
            </div>

            <div class="crt-sig-role">
              Accounting Staff
            </div>

          </td>


          <td>

            <div class="crt-sig-label">
              Checked by:
            </div>

            <div class="crt-sig-line">

              <img
                class="crt-sig-img"
                src="${SLIP_SIG_CHECKED_SRC}"
                alt="Checked signature"
              />

            </div>

            <div class="crt-sig-name">
              Gabriel V. Libacao Jr.
            </div>

            <div class="crt-sig-role">
              Chief Executive Officer
            </div>

          </td>

        </tr>

      </table>


      <!-- RECEIVED BY -->
      <div class="crt-doc-received">

        <table class="crt-received-table">

          <tr>

            <td class="crt-received-label">
              Received by:
            </td>

            <td class="crt-received-line">
              &nbsp;
            </td>

          </tr>

          <tr>

            <td></td>

            <td class="crt-received-caption">
              Signature over printed Name
            </td>

          </tr>

        </table>

      </div>


      <!-- FOOTER -->
      <div class="crt-doc-footer">

        Thank you for your trust and confidence with our business.<br/>

        Looking forward for more future business with you.

      </div>

    </div>

  </div>

  </body>
  </html>
  `;
}

// function generateCommissionSlipPdfBlob_(data) {
//   const html = buildCommissionSlipHtml_(data);
//   return HtmlService.createHtmlOutput(html)
//     .getBlob()
//     .getAs('application/pdf')
//     .setName('Commission-Slip.pdf');
// }

function generateCommissionSlipPdfBlob_(data) {
  let html = buildCommissionSlipHtml_(data);

  // Only fix the WIDTH. Do NOT force a fixed height — let the PDF page
  // shrink/grow to match the actual content height, which is what removes
  // the leftover white space at the bottom (or clipping if content is longer).
  // .crt-document is a fixed 760px wide with box-sizing: border-box, so
  // that 760px already includes its own padding/border — it's the FULL
  // rendered width. 760px = 7.9167in. The page must match that exactly
  // (not the old hardcoded 8.83in), or the leftover gets split as blank
  // margin on the left/right of the PDF page.
  const PAGE_WIDTH_IN = (760 / 96).toFixed(4) + 'in'; // "7.9167in"

  const pdfPageCss = `
    <style>
      @page {
        size: ${PAGE_WIDTH_IN};   /* width only — height is determined by content */
        margin: 0;
      }

      html,
      body {
        width: ${PAGE_WIDTH_IN} !important;
        height: auto !important;   /* was a fixed 7.30in */
        margin: 0 !important;
        padding: 0 !important;
        overflow: visible !important;  /* was 'hidden' — this was clipping/padding the page */
      }

      .crt-pdf-page {
        width: ${PAGE_WIDTH_IN} !important;
        height: auto !important;   /* was a fixed 7.30in */
        margin: 0 !important;
        padding: 0 !important;
        box-sizing: border-box !important;
      }

      .crt-document {
        width: 760px !important;
        margin: 0 auto !important;
        box-sizing: border-box !important;
      }
    </style>
  `;

  if (html.indexOf('</head>') !== -1) {
    html = html.replace('</head>', pdfPageCss + '</head>');
  } else {
    html = pdfPageCss + html;
  }

  return HtmlService
    .createHtmlOutput(html)
    .getBlob()
    .getAs('application/pdf')
    .setName('Commission-Slip.pdf');
}




// ── DIAGNOSTIC: run this alone first ──
function testPdfGeneration() {
  try {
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
    const blob = generateCommissionSlipPdfBlob_(slipData);
    Logger.log('PDF generated OK. Size: ' + blob.getBytes().length + ' bytes');
  } catch (e) {
    Logger.log('PDF GENERATION FAILED: ' + e.message);
    Logger.log(e.stack);
  }
}


// ── Animated scroll arrow (embedded) ──
const SCROLL_ARROW_SRC = 'data:image/gif;base64,R0lGODlhUAA3AIEAAP///1paWgAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQJEgAAACwAAAAAUAA3AAAIsgABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsmGAkyVTCjwZQGVKli5Lwow5cibNkDZvfsypsyPPnht/As0odOjFokYrIk06cSnThS0J8oz6FCrKgTmdPmV5FYBNrlSrHgS78ipZsQrJwjyLNi3Yt2HbJoTLVa5DunHtumWr12TdvhBb5gVMuLDhw4gTK17MuLHjx5AjS55MubLly5gza978OCAAIfkECRIAAAAsHwALABMAGACB////WlpaAAAAAAAACF0AAQgcKDCAQYIIEwIwGEChw4UHHyZkKHFixIoDKWLMeHGjxo0QG4IMOZLkyI8eO05EiHIhR5EFO1JkePEjzYY3Y4rMqfPgTJosbwqFSXAoUIdGiSocmrKlRJwOAwIAIfkECRIAAAAsHwAOABMAGACB////WlpaAAAAAAAACF0AAQgcKDCAQYIIEwIwGEChw4UHHyZkKHFixIoDKWLMeHGjxo0QG4IMOZLkyI8eO05EiHIhR5EFO1JkePEjzYY3Y4rMqfPgTJosbwqFSXAoUIdGiSocmrKlRJwOAwIAIfkECRIAAAAsHwALABMAGACB////WlpaAAAAAAAACF0AAQgcKDCAQYIIEwIwGEChw4UHHyZkKHFixIoDKWLMeHGjxo0QG4IMOZLky5gza978OCAAIfkECRIAAAAsHwALABMAGACB////WlpaAAAAAAAACF0AAQgcKDCAQYIIEwIwGEChw4UHHyZkKHFixIoDKWLMeHGjxo0QG4IMOZLkyI8eO05EiHIhR5EFO1JkePEjzYY3Y4rMqfPgTJosbwqFSXAoUIdGiSocmrKlRJwOAwIAOw==';

// ── Commission Slip document assets (embedded to avoid external hosting) ──
const SLIP_LOGO_SRC = 'data:image/png;base64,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';
const SLIP_SIG_PREPARED_SRC = 'data:image/png;base64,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';
const SLIP_SIG_CHECKED_SRC = 'data:image/png;base64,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';
const SLIP_FB_ICON_SRC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADcAAAA4CAYAAABZjWCTAAAA2UlEQVR4nO3YMQ7CMAxG4R/onRiQuAUSKyfryjUYOFeZuhXFCTixq/fNkfBT2jRCAgBgvw7WhZf7vHgOUuP9fJjmPloWRQqT7PMU46KFrSxzmXYuK+KymkYPIJVPv9b3fvjOWY/1FkPjPMOkgXHeYVKAx9LTkLgeuyYFOS1X/74N8Vj24HGHDRPngbisdh3n/imwftO+rTvf5td00rXlt8PvXGuYlCDuF8Rl5X6gbN08tg4PbiiViMuKuKyIy4q4rIjLirisinG9/vquZZnLtHPRAqPNAwDACB+1MzA7wPxDBwAAAABJRU5ErkJggg==';







// ============================================================
// PERSONALIZED COMMISSION SLIP RECIPIENTS
// ============================================================

// Positions that represent a specific person. The person\'s actual name
// is taken from the line\'s Particulars field.
const DRIVE_SAVE_POSITIONS = [
  'SM',
  'SUPERVISOR',
  'OM',
  'COFOUNDER',
  'CO-FOUNDER',
  'FOUNDER'
];
//add 'FUNDS' if also supposed to be saved on their Folder name

// Header label used on each person\'s personalized commission slip.
const POSITION_NAME_LABELS = {
  'SUPERVISOR': "Supervisor's Name",
  'SA': "Sale Agent\'s Name",
  'SM': "Sales Manager\'s Name",
  'OM': "Operations Manager\'s Name",
  'COFOUNDER': "Co-Founder's Name",
  'CO-FOUNDER': "Co-Founder's Name",
  'FOUNDER': "Founder's Name",
  'FUNDS': "Funds"
};

const POSITION_ROW_LABELS = {
  'SA': 'Sales Agent',
  'SM': 'Sales Manager',
  'SUPERVISOR': 'Supervisor',
  'OM': 'Operations Manager',
  'COFOUNDER': 'Co-Founder',
  'CO-FOUNDER': 'Co-Founder',
  'FOUNDER': 'Founder'
};

// Groups a release's breakdown lines by the actual person AND position they belong to.
// The main Sales Agent gets the SA group. SM/OM/CO-FOUNDER/FOUNDER lines
// use Particulars as the person's name.
//
// IMPORTANT: The key is NAME + POSITION. This means if the same person appears
// in the same release as both SM and OM, those lines stay in separate groups
// and therefore generate separate personalized PDFs.
// function groupSlipLinesByRecipient_(lines, salesAgent) {
//   const groups = {};

//   function addLine(rawName, position, line) {
//     const name = resolveCanonicalAgentName_(String(rawName || '').trim());
//     if (!name) return;

//     const posKey = String(position || '').toUpperCase().trim();
//     const key = normalizeAgentKey_(name) + '|' + posKey;

//     if (!groups[key]) {
//       groups[key] = {
//         name: name,
//         position: posKey,
//         label: POSITION_NAME_LABELS[posKey] || "Sale Agent's Name",
//         lines: []
//       };
//     }

//     if (line) groups[key].lines.push(line);
//   }

//   (lines || []).forEach(function(l) {
//     const position = String(l.position || '').toUpperCase().trim();

//     if (position === 'SA') {
//       addLine(salesAgent, 'SA', l);
//       return;
//     }

//     // FUNDS and unknown/company-only positions do not create personal PDFs.
//     if (DRIVE_SAVE_POSITIONS.indexOf(position) === -1) return;

//     // Use the dedicated Name field for the recipient's identity. Fall back
//     // to Particulars only for older releases saved before the Name column
//     // existed on the Commission Breakdown table.
//     const recipientName = l.name || l.particulars;
//     addLine(recipientName, position, l);
//   });

//   return Object.keys(groups)
//     .map(function(k) { return groups[k]; })
//     .filter(function(g) { return g.lines.length > 0; });
// }

function groupSlipLinesByRecipient_(lines, salesAgent) {
  const groups = {};

  function addLine(rawName, position, line) {
    const raw = String(rawName || '').trim();
    // A raw name may resolve to MULTIPLE people (joint SA credit, etc.) —
    // give each of them their own group so each gets their own PDF/email.
    const names = resolveCanonicalAgentNames_(raw);
    if (!names.length) return;

    const posKey = String(position || '').toUpperCase().trim();

    names.forEach(function(name) {
      if (!name) return;
      const key = normalizeAgentKey_(name) + '|' + posKey;

      if (!groups[key]) {
        groups[key] = {
          name: name,                 // canonical — used for email lookup & Drive folder
          displayName: raw || name,   // exactly as typed — used for slip/email display
          position: posKey,
          label: POSITION_NAME_LABELS[posKey] || "Sale Agent's Name",
          lines: []
        };
      }

      if (line) groups[key].lines.push(line);
    });
  }

  (lines || []).forEach(function(l) {
    const position = String(l.position || '').toUpperCase().trim();

    if (position === 'SA') {
      addLine(salesAgent, 'SA', l);
      return;
    }

    // FUNDS and unknown/company-only positions do not create personal PDFs.
    if (DRIVE_SAVE_POSITIONS.indexOf(position) === -1) return;

    const recipientName = l.name || l.particulars;
    addLine(recipientName, position, l);
  });

  return Object.keys(groups)
    .map(function(k) { return groups[k]; })
    .filter(function(g) { return g.lines.length > 0; });
}

// ============================================================
// SAVE COMMISSION RELEASE PDF TO GOOGLE DRIVE
// Creates an agent folder automatically if it doesn't exist.
// ============================================================


// Lists the actual recipient folders and saved PDFs, without history matching.
function getReleasedSlipDriveFiles() {
  const root = DriveApp.getFolderById(COMMISSION_RELEASE_DRIVE_FOLDER_ID);
  const folders = root.getFolders();
  const result = [];
  while (folders.hasNext()) {
    const folder = folders.next();
    if (folder.isTrashed()) continue;
    const files = folder.getFilesByType(MimeType.PDF);
    const pdfs = [];
    while (files.hasNext()) {
      const file = files.next();
      if (file.isTrashed()) continue;
      const modified = file.getLastUpdated();
      pdfs.push({id: file.getId(), name: file.getName(), url: file.getUrl(),
        modified: modified.toISOString(),
        modifiedDate: Utilities.formatDate(modified, Session.getScriptTimeZone(), 'yyyy-MM-dd')});
    }
    pdfs.sort((a, b) => b.modified.localeCompare(a.modified));
    result.push({id: folder.getId(), name: folder.getName(), url: folder.getUrl(), files: pdfs});
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

// Restrict file retrieval to PDFs inside a direct recipient folder of our root.
function getReleasedSlipDrivePdf(folderId, fileId) {
  const folders = DriveApp.getFolderById(COMMISSION_RELEASE_DRIVE_FOLDER_ID).getFolders();
  let folder = null;
  while (folders.hasNext()) {
    const candidate = folders.next();
    if (candidate.getId() === String(folderId) && !candidate.isTrashed()) {
      folder = candidate;
      break;
    }
  }
  if (!folder) throw new Error('Folder is not in Commission Released.');
  // Use the same enumeration as the browser listing, rather than a separate
  // getParents lookup that can disagree with the visible folder contents.
  const files = folder.getFilesByType(MimeType.PDF);
  while (files.hasNext()) {
    const file = files.next();
    if (file.getId() === String(fileId) && !file.isTrashed()) {
      return {success: true, fileName: file.getName(), base64: Utilities.base64Encode(file.getBlob().getBytes())};
    }
  }
  throw new Error('Saved PDF is no longer available in this folder. Refresh the slips.');
}

function saveCommissionSlipToDrive_(pdfBlob, salesAgent, voucherNo, position) {

  const MAIN_FOLDER_ID =
    COMMISSION_RELEASE_DRIVE_FOLDER_ID;

  if (!pdfBlob) {
    throw new Error('PDF blob is missing.');
  }

  const agentName = resolveCanonicalAgentName_(String(salesAgent || '').trim()); //String(salesAgent || '').trim();
  const voucher = String(voucherNo || '').trim();

  if (!agentName) {
    throw new Error('Sales Agent name is missing.');
  }

  if (!voucher) {
    throw new Error('Voucher No. is missing.');
  }

  const mainFolder =
    DriveApp.getFolderById(MAIN_FOLDER_ID);

  // Find or create the Sales Agent folder.
  const folders =
    mainFolder.getFoldersByName(agentName);

  let agentFolder;

  if (folders.hasNext()) {
    agentFolder = folders.next();
  } else {
    agentFolder = mainFolder.createFolder(agentName);
  }

  // SA keeps the original filename for backward compatibility.
  // Other roles get a position suffix so the same person can have separate
  // SM/OM/Founder/etc. PDFs for the same voucher without collisions.
  const posSuffix =
    (position && String(position).toUpperCase().trim() !== 'SA')
      ? ' (' + String(position).toUpperCase().trim() + ')'
      : '';

  const fileName =
    'Commission Release - ' + voucher + posSuffix + '.pdf';

  // Prevent duplicates if Released is triggered more than once.
  const existingFiles =
    agentFolder.getFilesByName(fileName);

  if (existingFiles.hasNext()) {

    const existingFile = existingFiles.next();

    console.log(
      'Commission PDF already exists: ' +
      existingFile.getUrl()
    );

    return {
      success: true,
      alreadyExists: true,
      fileId: existingFile.getId(),
      fileName: existingFile.getName(),
      folderName: agentFolder.getName(),
      url: existingFile.getUrl()
    };
  }

  // Save the generated PDF.
  const file =
    agentFolder.createFile(
      pdfBlob.copyBlob().setName(fileName)
    );

  console.log(
    '========================================'
  );
  console.log(
    'COMMISSION PDF SAVED TO DRIVE'
  );
  console.log(
    'Sales Agent: ' + agentName
  );
  console.log(
    'Folder: ' + agentFolder.getName()
  );
  console.log(
    'File: ' + fileName
  );
  console.log(
    'URL: ' + file.getUrl()
  );
  console.log(
    '========================================'
  );

  return {
    success: true,
    alreadyExists: false,
    fileId: file.getId(),
    fileName: file.getName(),
    folderName: agentFolder.getName(),
    url: file.getUrl()
  };
}

// ── Fetch a previously saved commission slip PDF's raw bytes, for inline viewing ──
// Same folder/filename convention as saveCommissionSlipToDrive_, but returns
// base64 content instead of a Drive link so the CMS can render it in-app.
function getSavedCommissionSlipPdfBase64(recipientName, voucherNo, position) {
  try {
    const MAIN_FOLDER_ID = COMMISSION_RELEASE_DRIVE_FOLDER_ID;

    const agentName = resolveCanonicalAgentName_(String(recipientName || '').trim());
    const voucher = String(voucherNo || '').trim();
    const pos = String(position || 'SA').toUpperCase().trim();

    if (!agentName) return { success: false, error: 'Recipient name is missing.' };
    if (!voucher) return { success: false, error: 'Voucher No. is missing.' };

    const mainFolder = DriveApp.getFolderById(MAIN_FOLDER_ID);
    const folders = mainFolder.getFoldersByName(agentName);

    if (!folders.hasNext()) {
      return { success: false, error: 'No saved slips found for ' + agentName + '.' };
    }
    const agentFolder = folders.next();

    const posSuffix = (pos && pos !== 'SA') ? ' (' + pos + ')' : '';
    const fileName = 'Commission Release - ' + voucher + posSuffix + '.pdf';

    const files = agentFolder.getFilesByName(fileName);
    if (!files.hasNext()) {
      return { success: false, error: 'Slip "' + fileName + '" not found in ' + agentName + "'s folder." };
    }

    const file = files.next();
    const base64 = Utilities.base64Encode(file.getBlob().getBytes());

    return { success: true, base64: base64, fileName: file.getName() };
  } catch (error) {
    console.error('getSavedCommissionSlipPdfBase64:', error.toString());
    return { success: false, error: error.toString() };
  }
}
// Returns a commission slip PDF (base64) for one recipient of a history row.
// Released -> saved Drive copy if it exists, otherwise generated on the fly.
// Pending / FUNDS -> always generated on the fly (nothing saved, nothing emailed).
function getCommissionSlipPdfBase64ForRow(rowNumber, position, recipientName) {
  try {
    const sh = getReleaseHistorySheet_();
    const rn = parseInt(rowNumber, 10);
    if (isNaN(rn) || rn < 2 || rn > sh.getLastRow()) {
      return { success: false, error: 'Invalid row number: ' + rowNumber };
    }

    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
      .map(h => String(h || '').trim());
    const rowData = sh.getRange(rn, 1, 1, sh.getLastColumn()).getValues()[0];
    const get = name => {
      const i = headers.indexOf(name);
      return i > -1 ? rowData[i] : '';
    };

    const status = String(get('Status') || 'Pending').trim();
    const voucherNo = String(get('Voucher No.') || '').trim();
    const pos = String(position || 'SA').toUpperCase().trim();

    // Released -> prefer the official Drive copy.
    if (status.toLowerCase() === 'released' && pos !== 'FUNDS') {
      const saved = getSavedCommissionSlipPdfBase64(recipientName, voucherNo, pos);
      if (saved && saved.success) return saved;
    }

    // Otherwise build the slip directly from Breakdown JSON.
    let lines = [];
    try {
      lines = JSON.parse(get('Breakdown JSON') || '[]');
    } catch (e) {
      lines = [];
    }

    const salesAgent = String(
      get('Sales Agent') || get("Sales Agent's Name") || ''
    ).trim();

    let recipient = null;

    if (pos === 'FUNDS') {
      const fundsLines = lines.filter(l =>
        String(l.position || '').toUpperCase().trim() === 'FUNDS'
      );

      if (!fundsLines.length) {
        return {
          success: false,
          error: 'No FUNDS line on this release.'
        };
      }

      recipient = {
        displayName: fundsLines[0].name || fundsLines[0].particulars || 'Funds',
        name: fundsLines[0].name || fundsLines[0].particulars || 'Funds',
        label: POSITION_NAME_LABELS['FUNDS'],
        position: 'FUNDS',
        lines: fundsLines
      };
    } else {
      const key = normalizeAgentKey_(recipientName);

      recipient = groupSlipLinesByRecipient_(lines, salesAgent).find(g =>
        g.position === pos &&
        (
          normalizeAgentKey_(g.name) === key ||
          normalizeAgentKey_(g.displayName) === key
        )
      );
    }

    if (!recipient) {
      return {
        success: false,
        error: 'Recipient not found on this release.'
      };
    }

    const blob = generateCommissionSlipPdfBlob_({
      releaseDateFmt: get('Release Date') || '',
      smName: recipient.displayName || recipient.name,
      nameLabel: recipient.label || POSITION_NAME_LABELS[pos] || "Sale Agent's Name",
      voucherNo: voucherNo,
      tsp: get('TSP') || 0,
      overallRate: get('Overall Rate (%)') || 0,
      buyer: get("Buyer's Name") || get('Buyer') || '',
      projectName: get('Project') || get("Project's Name") || '',
      unitId: get('Unit ID') || '',
      lines: recipient.lines
    });

    return {
      success: true,
      base64: Utilities.base64Encode(blob.getBytes()),
      fileName:
        'Commission Slip - ' +
        voucherNo +
        ' (' +
        pos +
        ')' +
        (status.toLowerCase() === 'released' ? '' : ' - PREVIEW') +
        '.pdf',
      generated: true
    };

  } catch (error) {
    console.error(
      'getCommissionSlipPdfBase64ForRow:',
      error.toString()
    );
    return {
      success: false,
      error: error.toString()
    };
  }
}




function testDriveAccess() {

  const folderId = COMMISSION_RELEASE_DRIVE_FOLDER_ID;

  const folder = DriveApp.getFolderById(folderId);

  Logger.log('Drive access OK');
  Logger.log('Folder: ' + folder.getName());
  Logger.log('URL: ' + folder.getUrl());
}

function testCommissionDriveSave() {

  const folderId =
    COMMISSION_RELEASE_DRIVE_FOLDER_ID;

  const folder = DriveApp.getFolderById(folderId);

  const file = folder.createFile(
    'TEST - Commission Released.txt',
    'This is a test file.'
  );

  Logger.log('FILE CREATED');
  Logger.log('Name: ' + file.getName());
  Logger.log('URL: ' + file.getUrl());
}

//testDriveAccess();


function removeCommissionSlipFromDrive_(salesAgent, voucherNo, position) {

  const MAIN_FOLDER_ID =
    COMMISSION_RELEASE_DRIVE_FOLDER_ID;

  const agentName = resolveCanonicalAgentName_(String(salesAgent || '').trim());//String(salesAgent || '').trim();
  const voucher = String(voucherNo || '').trim();

  if (!agentName) {
    console.log('Cannot remove PDF: Sales Agent is empty.');
    return;
  }

  if (!voucher) {
    console.log('Cannot remove PDF: Voucher No. is empty.');
    return;
  }

  const mainFolder =
    DriveApp.getFolderById(MAIN_FOLDER_ID);

  const folders =
    mainFolder.getFoldersByName(agentName);

  if (!folders.hasNext()) {
    console.log(
      'Sales Agent folder not found: ' + agentName
    );
    return;
  }

  const agentFolder = folders.next();

  // MUST match saveCommissionSlipToDrive_ exactly.
  const posSuffix =
    (position && String(position).toUpperCase().trim() !== 'SA')
      ? ' (' + String(position).toUpperCase().trim() + ')'
      : '';

  const fileName =
    'Commission Release - ' + voucher + posSuffix + '.pdf';

  const files =
    agentFolder.getFilesByName(fileName);

  let removed = false;

  while (files.hasNext()) {

    const file = files.next();

    // Move to Trash rather than permanently deleting.
    file.setTrashed(true);
    removed = true;

    console.log(
      'Removed commission PDF: ' + fileName
    );
  }

  if (!removed) {
    console.log(
      'Commission PDF not found: ' +
      agentName + '/' + fileName
    );
  }
}



