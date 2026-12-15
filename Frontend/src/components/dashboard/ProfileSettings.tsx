"use client";

import { SectionBanner } from "@/components/dashboard/SectionBanner";
import { useState, useRef, type FormEvent } from "react";
import { Camera, MapPin, UserRound, Save } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { doctorApi } from "@/lib/api";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { PhotoCrop, readPhoto } from "./PhotoCrop";

export function ProfileSettings({ openWebsite }: { openWebsite?: () => void }) {
  const { user, refreshProfile } = useAuth();
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [editing, setEditing] = useState<HTMLImageElement>();
  const [original, setOriginal] = useState<HTMLImageElement>();
  const picker = useRef<HTMLInputElement>(null);
  if (!user) return null;
  const doctor = user.role === "doctor";
  const current = photo === undefined ? user.profileImage : photo;
  const busy = saving || processing;
  async function choose(file?: File | string) {
    if (!file) return;
    setProcessing(true);
    setMessage("");
    try {
      setEditing(await readPhoto(file));
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setProcessing(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) || "").trim();
    const name = read("name"),
      phone = read("phone"),
      address = read("address");
    if (!name) return setMessage("Enter your name.");
    if (doctor && !read("clinic")) return setMessage("Enter your clinic name.");
    if (phone && !/^(?:\+?91)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, "")))
      return setMessage("Enter a valid Indian mobile number.");
    setMessage("");
    setSaving(true);
    let saved = false;
    try {
      await doctorApi.updateProfile({
        name,
        phone,
        address,
        profileImage: photo,
        ...(doctor && {
          clinicName: read("clinic"),
          medicalRegistrationNumber: read("registration"),
        }),
      });
      saved = true;
      await refreshProfile();
      setPhoto(undefined);
      setMessage("Profile saved.");
    } catch {
      setMessage(
        saved
          ? "Saved. Refresh the page to see your updated profile."
          : "Couldn’t save your profile. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <SectionBanner
        area="Account"
        title="Profile settings"
        description="Manage your photo, contact details and address."
      />
      {editing && (
        <PhotoCrop
          image={editing}
          cancel={() => setEditing(undefined)}
          apply={(data) => {
            setOriginal(editing);
            setPhoto(data);
            setEditing(undefined);
            setMessage("Photo ready. Save your profile to apply it.");
          }}
        />
      )}
      <form onSubmit={save} className="grid items-start gap-5 lg:grid-cols-[minmax(240px,1fr)_2fr]">
        <Card className="portrait-panel flex flex-col items-center gap-3 p-6 text-center">
          <Avatar className="size-28 ring-4 ring-accent">
            {current && (
              <AvatarImage src={current} alt="Your profile photo" className="object-cover" />
            )}
            <AvatarFallback className="text-3xl font-heading">
              {user.fullName?.trim().slice(0, 1).toUpperCase() || "D"}
            </AvatarFallback>
          </Avatar>
          <div className="max-w-full">
            <h2 className="text-xl font-semibold">{user.fullName}</h2>
            <p className="text-sm text-muted-foreground">
              {doctor ? "Doctor" : user.role === "admin" ? "Administrator" : "Shop owner"}
            </p>
            <p className="mt-2 break-all text-sm">{user.email}</p>
          </div>
          <input
            hidden
            type="file"
            ref={picker}
            accept="image/jpeg,image/png,image/webp"
            aria-label="Profile photo"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            type="button"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <Camera />
            {processing ? "Preparing…" : current ? "Change photo" : "Add photo"}
          </Button>
          {current && (
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={() => (original ? setEditing(original) : void choose(current))}
            >
              Adjust photo
            </Button>
          )}
          {current && (
            <Button
              variant="ghost"
              type="button"
              disabled={busy}
              onClick={() => {
                setOriginal(undefined);
                setPhoto(null);
                setMessage("Save your profile to remove the photo.");
              }}
            >
              Remove photo
            </Button>
          )}
          <small className="text-muted-foreground">JPG, PNG or WebP up to 5 MB</small>
          {message && <p className="text-sm lg:hidden">{message}</p>}
        </Card>
        <Card className="p-5 sm:p-7">
          <fieldset disabled={busy} className="grid min-w-0 gap-5 sm:grid-cols-2">
            <h2 className="flex items-center gap-2 text-xl font-semibold sm:col-span-2">
              <UserRound size={19} />
              Contact details
            </h2>
            <label className="space-y-2 text-sm font-medium">
              Full name
              <Input
                name="name"
                defaultValue={user.fullName}
                required
                maxLength={100}
                autoComplete="name"
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Mobile number
              <Input
                name="phone"
                type="tel"
                autoComplete="tel"
                required={doctor}
                defaultValue={user.phone}
                maxLength={20}
              />
            </label>
            {doctor && (
              <>
                <label className="space-y-2 text-sm font-medium">
                  Clinic name
                  <Input
                    name="clinic"
                    defaultValue={user.clinicName}
                    required
                    maxLength={150}
                    autoComplete="organization"
                  />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Dental registration number
                  <Input
                    name="registration"
                    defaultValue={user.medicalRegistrationNumber}
                    maxLength={80}
                  />
                </label>
              </>
            )}
            <label className="space-y-2 text-sm font-medium sm:col-span-2">
              <span className="flex items-center gap-2">
                <MapPin size={16} />
                {doctor ? "Clinic delivery address" : "Work address"}
              </span>
              <Textarea
                name="address"
                rows={4}
                autoComplete="street-address"
                defaultValue={user.address}
                maxLength={500}
                placeholder="Building, street, locality and PIN code"
              />
              <span className="block text-xs text-muted-foreground">
                {doctor
                  ? "Used for future checkouts. Existing invoices stay unchanged."
                  : "This address is for your account. Public shop details are managed separately."}
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button size="lg" type="submit">
                <Save />
                {saving ? "Saving…" : "Save profile"}
              </Button>
              <p role="status" className="text-sm">
                {message}
              </p>
            </div>
          </fieldset>
        </Card>
      </form>
      {openWebsite && (
        <Button
          className="h-auto max-w-full whitespace-normal"
          variant="outline"
          onClick={openWebsite}
        >
          Manage website content and depot contact details
        </Button>
      )}
    </section>
  );
}
