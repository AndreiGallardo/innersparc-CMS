// Private editor check. No writes or workflow actions.
function inspectCmsCopy_() {
  const ss = SpreadsheetApp.openById('1wOITkWBA3JHtR-kiQeRmU5moDS3KTo21kO8epn-j3DU');
  console.log('CMS check',ss.getName(),ss.getSheets().length,ss.getSheetByName('Commission Release History').getLastRow());
}
