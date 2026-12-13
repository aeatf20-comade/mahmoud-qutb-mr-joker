# UI Vision Replicator

## Purpose
Analyze pasted (`Ctrl+V`), dropped, or uploaded screenshots via Gemini multimodal `inlineData` to replicate UI designs or diagnose visual/console errors.

## When to Use
When the user attaches an image in the composer and asks to build a matching UI, inspect a design, or fix a screenshot error.

## Step-by-Step Execution
1. Compress the image client-side (max 1280px) and send `imageDataUrl` to `/api/joker-brain` or `/api/joker-engineer`.
2. Pass `{ inlineData: { mimeType, data } }` to Gemini Vision.
3. Extract exact colors, layout structure, and components (for UI builds) or exact error text (for bug screenshots).
4. Execute the build/fix and update the live preview immediately.

## Strict Constraints
- Never guess image contents if no image was attached or if vision failed.
