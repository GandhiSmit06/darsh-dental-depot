import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export async function readPhoto(source: File | string) {
  if (
    typeof source !== "string" &&
    (!["image/jpeg", "image/png", "image/webp"].includes(source.type) ||
      source.size > 5 * 1024 * 1024)
  )
    throw Error("Choose a JPG, PNG or WebP photo up to 5 MB.");
  const image = new Image();
  if (typeof source === "string") {
    image.crossOrigin = "anonymous";
    image.src = source;
  } else {
    const reader = new FileReader();
    image.src = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(Error("Unable to read this photo."));
      reader.readAsDataURL(source);
    });
  }
  await image.decode().catch(() => {
    throw Error("Unable to open this photo. Choose the original file again.");
  });
  return image;
}

const center = { x: 0, y: 0 };
export function PhotoCrop({
  image,
  apply,
  cancel,
}: {
  image: HTMLImageElement;
  apply: (data: string) => void;
  cancel: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState(center);
  const [error, setError] = useState("");
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const scale = zoom / Math.min(w, h);
  const width = w * scale,
    height = h * scale;
  const fit = Math.min(w, h) / Math.hypot(w, h);
  const limit = (offset: number, extent: number) =>
    Math.sign(offset) * Math.min(Math.abs(offset), Math.max(0, (extent - 1) / 2));
  const x = limit(position.x, width),
    y = limit(position.y, height);
  const left = (1 - width) / 2 + x,
    top = (1 - height) / 2 + y;
  function resize(next: number) {
    setZoom(next);
    setPosition({ x: (x * next) / zoom, y: (y * next) / zoom });
  }
  function draw(canvas: HTMLCanvasElement) {
    const size = canvas.width;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.fillStyle = "#ecf3f1";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(image, left * size, top * size, width * size, height * size);
    return true;
  }
  function finish() {
    try {
      const canvas = document.createElement("canvas");
      const size = 192;
      canvas.width = canvas.height = size;
      if (!draw(canvas)) throw Error();
      apply(canvas.toDataURL("image/jpeg", 0.84));
    } catch {
      setError("Couldn’t crop this photo. Choose a local image and try again.");
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) cancel();
      }}
    >
      <DialogContent className="max-h-[92dvh] w-[94vw] max-w-sm overflow-y-auto rounded-3xl">
        <DialogTitle>Adjust photo</DialogTitle>
        <DialogDescription>
          Drag or use the arrow keys to position your photo inside the circle.
        </DialogDescription>
        <div
          className="relative mx-auto aspect-square w-full max-w-[min(16rem,40dvh)] touch-none cursor-move overflow-hidden rounded-full bg-[#ecf3f1] focus-visible:ring-2 focus-visible:ring-primary"
          tabIndex={0}
          role="group"
          aria-label="Photo position"
          onPointerDown={(e) => {
            if (!e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const size = e.currentTarget.clientWidth;
            drag.current = { id: e.pointerId, x: e.clientX / size - x, y: e.clientY / size - y };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const size = e.currentTarget.clientWidth;
            setPosition({ x: e.clientX / size - d.x, y: e.clientY / size - d.y });
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(e) => {
            if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
            e.preventDefault();
            setPosition({
              x: x + (e.key === "ArrowLeft" ? -0.03 : e.key === "ArrowRight" ? 0.03 : 0),
              y: y + (e.key === "ArrowUp" ? -0.03 : e.key === "ArrowDown" ? 0.03 : 0),
            });
          }}
        >
          <canvas
            aria-hidden="true"
            width={480}
            height={480}
            className="w-full pointer-events-none"
            ref={(canvas) => {
              if (canvas) draw(canvas);
            }}
          />
        </div>
        <label className="grid gap-2 text-sm font-semibold">
          Zoom · {Math.round(zoom * 100)}%
          <input
            type="range"
            min={fit}
            max={4}
            step="any"
            value={zoom}
            onChange={(e) => resize(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </label>
        <div className="flex justify-between">
          <Button variant="ghost" onClick={() => resize(fit)}>
            Fit whole photo
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setPosition(center);
              setZoom(1);
            }}
          >
            Reset
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={cancel}>
            Cancel
          </Button>
          <Button onClick={finish}>Apply crop</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
