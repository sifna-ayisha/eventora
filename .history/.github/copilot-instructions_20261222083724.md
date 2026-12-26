<!-- Use this file to provide workspace-specific custom instructions for Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->
- [ ] Verify that the copilot-instructions.md file in the .github directory is created.
- [ ] Clarify Project Requirements
- [ ] Scaffold the Project
- [ ] Customize the Project
- [ ] Install Required Extensions
- [ ] Compile the Project
- [ ] Create and Run Task
- [ ] Launch the Project
- [ ] Ensure Documentation is Complete

Project conventions:
- Keep organization-scoped data tenant-safe; derive organizationId from authenticated membership, never from request bodies.
- Validate API inputs with Zod, enforce authorization on the server, and use fetch for frontend requests.
- Keep integrations disabled until their environment credentials are configured.
- Run workspace typechecks and builds before declaring a change complete.
