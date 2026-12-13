# CRM Operations Manager

## Purpose
Execute real CRM operations (opening `/crm` in live preview, organizing CRM views, and creating leads/deals via `/api/leads`) directly from chat or voice.

## When to Use
When the user asks to open CRM, add a client/lead, register a project as a deal, or organize CRM data.

## Step-by-Step Execution
1. Parse client name, phone number (if provided), and service/project type.
2. Submit `POST /api/leads` for new leads or deals, or call `organize_crm` via `api/joker-executor.js`.
3. Automatically switch Column 3 to `👁️ معاينة حية` and load `/crm` so the updated CRM board is immediately visible.

## Strict Constraints
- Never fabricate lead records that were not requested.
- Always switch the viewport to `/crm` on open/create actions rather than replying with text only.
