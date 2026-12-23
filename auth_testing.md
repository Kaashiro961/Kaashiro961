See the auth skill Clerk testing reference (references/clerk/testing.md). Summary for this app:
- Emergent-managed Clerk (email + password, Google). Preview uses the development instance; bot protection blocks headless sign-up/password sign-in, so use the backend API session-token method and the sign-in ticket method (window.Clerk.client.signIn.create({strategy:"ticket"})) described there.
- Test users: <name>+clerk_test@example.com, verification code 424242 for hand sign-up.
- Never print CLERK_SECRET_KEY; read it from the backend env inside scripts.
- Verify: protected API 401 without token / 200 with; signed-in UI renders; sign-out returns to /sign-in.
