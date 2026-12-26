<!-- Use this file to provide workspace-specific custom instructions for Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

- [x] Verify that the copilot-instructions.md file in the .github directory is created.
- [x] Clarify Project Requirements
- [x] Scaffold the Project
- [x] Customize the Project
- [x] Install Required Extensions (none required)
- [x] Compile the Project
- [x] Create and Run Task (Build MakeMyPass)
- [x] Launch the Project (web dashboard development server started with user confirmation)
- [x] Ensure Documentation is Complete

Project conventions:

- Keep organization-scoped data tenant-safe; derive organizationId from authenticated membership, never from request bodies.
- Validate API inputs with Zod, enforce authorization on the server, and use fetch for frontend requests.
- Keep integrations disabled until their environment credentials are configured.
- Run workspace typechecks and builds before declaring a change complete.

## Portal implementation status

- [x] Eventora branding and role portal routes
- [x] Centralized portal login and role redirect
- [x] Organizer organization membership and switching
- [x] Admin, organizer and client dashboards
- [x] Password reset and email verification backend foundations
- [x] Local file storage abstraction and private download authorization
- [x] Dynamic organizer/admin/client MongoDB summary APIs
- [ ] Full module CRUD for tasks, quests, expenses, reminders, programs and speakers
- [ ] Payment gateway and WhatsApp Cloud integration
- [ ] Report CSV exports
