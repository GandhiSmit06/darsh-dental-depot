// Supabase Auth now generates and verifies codes for the current session.
export const POST = () =>
  Response.json({ success: false, message: "Use the clinic sign-in page." }, { status: 410 });
