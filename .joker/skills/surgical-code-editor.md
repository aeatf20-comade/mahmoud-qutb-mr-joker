# Surgical Code Editor

## Purpose
Apply targeted, minimal edits or code injections to existing project files inside the live IDE editor without rewriting unrelated code.

## When to Use
When the user asks to modify, fix, add a feature to an existing file, or pastes a real code snippet to inject.

## Step-by-Step Execution
1. Identify the active project and target file (`index.html`, `style.css`, `app.js`, etc.).
2. Read the existing file content and create a timestamped backup in `.engineer-backups/`.
3. Merge or replace only the targeted section, preserving all existing functionality and avoiding `<40%` shrink loss.
4. Stream the updated code into the editor with green diff highlight and refresh the live preview iframe.

## Strict Constraints
- Never inject Arabic prose or numbered prompts as source code.
- Validate JavaScript syntax before finalizing the write.
