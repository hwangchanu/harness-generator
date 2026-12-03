---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
---

# React

- Function components and hooks only. Keep components small; extract logic into hooks or plain functions.
- Derive state instead of syncing it with effects; `useEffect` is for external systems only.
- Every interactive element is keyboard-accessible and has an accessible name.
- Match the existing styling approach in the repo; do not introduce a new one.
