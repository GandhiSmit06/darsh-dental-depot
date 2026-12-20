import { supabase } from "@/lib/supabase";
export async function toggleAlerts() {
  const key = process.env.NEXT_PUBLIC_DDD_VAPID;
  if (!key || !("PushManager" in window) || !("Notification" in window) || !navigator.serviceWorker)
    return "Push is unavailable on this device. Your dashboard still shows notifications.";
  if (!confirm("Enable or turn off generic shop notifications on this device?"))
    return "Alerts unchanged.";
  if (
    Notification.permission === "default" &&
    (await Notification.requestPermission()) !== "granted"
  )
    return "Notifications are off in device settings.";
  const registration = await navigator.serviceWorker.ready;
  const current = await registration.pushManager.getSubscription();
  if (current) {
    if (!confirm("Turn off push notifications on this device?")) return "Alerts unchanged.";
    const { error } = await supabase.from("ddd_push").delete().eq("endpoint", current.endpoint);
    if (error) throw error;
    await current.unsubscribe();
    return "Push alerts off.";
  }

  if ((await Notification.requestPermission()) !== "granted")
    return "Notifications are off in your device settings.";
  const sub = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
  const { error } = await supabase
    .from("ddd_push")
    .insert({ endpoint: sub.endpoint, subscription: sub.toJSON() });
  if (error) {
    await sub.unsubscribe();
    throw error;
  }
  return "Push alerts on.";
}
