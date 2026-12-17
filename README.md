# InnerSparc CMS

A Google Apps Script-based Content Management System for commission tracking, sales management, and financial reporting.

## Project Structure

```
innersparc-CMS/
├── src/
│   ├── scripts/     # Server-side Google Apps Script files (.gs, .js)
│   ├── html/        # Client-side HTML templates
│   └── lib/         # Shared libraries and utilities
├── tests/           # Test files
├── docs/            # Documentation
├── .clasp.json      # clasp configuration
├── appsscript.json  # Apps Script manifest
└── .gitignore
```

## Modules

### Commission Management
- **Commissions** - Main commission tracking interface
- **CommissionReleaseHistory** - Historical commission releases
- **CommissionReleaseTemplate** - Templates for commission releases
- **CommissionSlipPdfDrive** - PDF generation and Drive storage
- **CommissionEmailTracking** - Email tracking for commissions

### Sales & Dashboard
- **Sales** - Sales tracking and management
- **SalesDashboard** - Visual sales dashboard
- **Dashboard** - Main dashboard

### Financial
- **FinancialStatements** - Financial reporting
- **CashAdvanceSchedule** - Cash advance scheduling
- **CompanyCashAdvance** - Company cash advances
- **TSP_Formula** - TSP calculation formulas

### Developer & Reports
- **Developers** - Developer management
- **DeveloperReports** - Developer performance reports
- **ReportCard** - Report card generation
- **AgentsDevelopers** - Agent/developer management

### Utilities
- **Config** - Configuration management
- **Utils** - Shared utilities
- **Code** - Common code functions
- **SharedJS** - Shared JavaScript
- **Styles** - Shared styles
- **TableEnhancements** - Table UI enhancements

## Getting Started

### Prerequisites
- Google Account
- [clasp](https://github.com/google/clasp) installed globally: `npm install -g @google/clasp`

### Installation
```bash
# Clone the repository
git clone <repository-url>
cd innersparc-CMS

# Login to clasp
clasp login

# Push to Apps Script
clasp push
```

### Development
```bash
# Pull changes from Apps Script
clasp pull

# Open the Apps Script editor
clasp open

# Watch for changes (auto-push on save)
clasp push --watch
```

## Deployment

### Web App Deployment
```bash
# Deploy as web app
clasp deploy --description "Version description"
```

### Managing Deployments
```bash
# List deployments
clasp deployments

# Redeploy specific deployment
clasp redeploy <deploymentId> <versionNumber>
```

## Configuration

The project uses `appsscript.json` for manifest configuration including:
- Timezone: Asia/Manila
- OAuth scopes for Drive, Sheets, Gmail, etc.
- Web app access settings
- Advanced services (Drive API v3)

## Scripts Organization

### Server-Side Scripts (`src/scripts/`)
Files ending in `.gs` or `.js` that run on Google's servers.

### Client-Side HTML (`src/html/`)
HTML templates served to the browser. These can include client-side JavaScript.

## Contributing

1. Create a feature branch
2. Make your changes
3. Test with `clasp push`
4. Submit a pull request

## License

Internal project - InnerSparc