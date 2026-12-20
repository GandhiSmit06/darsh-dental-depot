export function GET(req: Request) {
  const host = new URL(req.url).hostname;
  const preview = host === "mobile-darsh-dental-depot.gsmit5605.workers.dev";
  const fingerprint = preview
    ? "4A:2E:26:CC:96:74:61:95:D1:B9:C1:FF:7B:58:FD:4B:F6:BE:2F:B0:48:CF:29:C4:AF:71:89:59:23:8D:C3:3A"
    : process.env.ANDROID_SIGNING_SHA256;
  if (
    (!preview && host !== "darsh-dental-depot.gsmit5605.workers.dev") ||
    !fingerprint ||
    !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/i.test(fingerprint)
  )
    return Response.json([]);
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "in.darshdentaldepot.app" + (preview ? ".preview" : ""),
        sha256_cert_fingerprints: [fingerprint.toUpperCase()],
      },
    },
  ]);
}
