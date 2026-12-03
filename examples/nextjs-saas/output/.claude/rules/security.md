# Security

- Never read, print, or commit secrets. Protected paths: `.env`, `.env.*`, `**/secrets/**`, `**/*.pem`, `**/*.key`.
- Configuration comes from environment variables; add new ones to the example env file, never real values.
- Validate and sanitize all external input at the boundary (HTTP handlers, CLI args, file parsers).
- Use parameterized queries / the ORM's query builder. Never build SQL or shell commands by string concatenation with user input.
- Adding a dependency requires a one-line justification to the user (why, maintenance status, size).
