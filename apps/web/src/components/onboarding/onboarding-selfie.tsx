"use client";

import { Camera, Check, RotateCcw, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOnboardingDraft } from "./onboarding-draft";
import { FieldError } from "./onboarding-fields";
import { ProfilePhoto } from "./onboarding-media";

const cameraButtonClasses = "h-auto min-h-11 w-full py-2 whitespace-normal";

const selfieExamples = [
  {
    src: "/images/selfie-example-avoid-dark.jpg",
    alt: "Selfie to avoid: face too dark or backlit",
    good: false,
  },
  {
    src: "/images/selfie-example-avoid-covered.jpg",
    alt: "Selfie to avoid: face covered with sunglasses and hand",
    good: false,
  },
  {
    src: "/images/selfie-example-perfect-1.jpg",
    alt: "Perfect selfie: woman in bright lighting with an open hand beside her face",
    good: true,
  },
  {
    src: "/images/selfie-example-perfect-2.jpg",
    alt: "Perfect selfie: man in bright lighting with his face and open hand clearly in frame",
    good: true,
  },
] as const;

function stopTracks(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

function capturePhoto(video: HTMLVideoElement) {
  const scale = Math.min(1, 2048 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Photo capture unavailable");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
}

export function SelfieFields({
  error,
  onCameraActiveChange,
}: {
  error?: string;
  onCameraActiveChange?: (active: boolean) => void;
}) {
  const { draft, update } = useOnboardingDraft();
  const selfie = draft.verificationSelfie;
  const hasSelfie = Boolean(selfie);
  const [mode, setMode] = useState<"idle" | "opening" | "live" | "capturing">("idle");
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string>();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef<AbortController | null>(null);

  const setCameraMode = useCallback(
    (next: "idle" | "opening" | "live" | "capturing") => {
      setMode(next);
      onCameraActiveChange?.(next !== "idle");
    },
    [onCameraActiveChange],
  );

  const releaseCamera = useCallback(() => {
    stopTracks(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const cancelCamera = useCallback(() => {
    request.current?.abort();
    request.current = null;
    releaseCamera();
    setCameraMode("idle");
    setReady(false);
  }, [releaseCamera, setCameraMode]);

  useEffect(() => {
    window.addEventListener("pagehide", cancelCamera);
    return () => {
      window.removeEventListener("pagehide", cancelCamera);
      request.current?.abort();
      releaseCamera();
      onCameraActiveChange?.(false);
    };
  }, [cancelCamera, onCameraActiveChange, releaseCamera]);

  async function startCamera() {
    cancelCamera();
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is unavailable. Open this page over HTTPS in a browser with camera access.",
      );
      return;
    }
    const operation = new AbortController();
    request.current = operation;
    setCameraMode("opening");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "user" } },
      });
      if (operation.signal.aborted || !video.current) {
        stopTracks(media);
        return;
      }
      stream.current = media;
      video.current.srcObject = media;
      setCameraMode("live");
      await video.current.play();
    } catch (failure) {
      if (operation.signal.aborted) return;
      cancelCamera();
      if (failure instanceof DOMException && failure.name === "NotAllowedError") {
        setCameraError("Allow camera access in your browser, then try again.");
      } else {
        setCameraError("Couldn’t open the camera. Check that a camera is connected and try again.");
      }
    }
  }

  async function takeSelfie() {
    const operation = request.current;
    const frame = video.current;
    if (!operation || !frame) return;
    setCameraMode("capturing");
    try {
      if (
        !frame.videoWidth ||
        !frame.videoHeight ||
        !stream.current?.getVideoTracks().some((track) => track.readyState === "live")
      ) {
        throw new Error("Camera frame unavailable");
      }
      const photo = capturePhoto(frame);
      releaseCamera();
      const blob = await photo;
      if (operation.signal.aborted) return;
      if (blob?.type !== "image/jpeg") throw new Error("JPEG capture unavailable");
      update({
        verificationSelfie: {
          id: "selfie",
          file: new File([blob], "selfie.jpg", { type: "image/jpeg" }),
        },
      });
    } catch {
      if (!operation.signal.aborted) {
        setCameraError("Couldn’t capture the selfie. Open the camera and try again.");
      }
    } finally {
      if (!operation.signal.aborted) cancelCamera();
    }
  }

  const message = cameraError || error;
  const showViewfinder = mode !== "idle" || hasSelfie;
  const previewUnavailable = Boolean(selfie && !selfie.file && failedPreviewUrl === selfie.url);
  const errorAttributes = {
    "aria-invalid": Boolean(message),
    "aria-describedby": message ? "selfie-camera-error" : undefined,
  };

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="selfie-examples-heading" className="border-b border-border pb-4">
        <h2 id="selfie-examples-heading" className="sr-only">
          Selfie examples
        </h2>
        <ul className="grid grid-cols-4 gap-2 sm:gap-3">
          {selfieExamples.map((example) => (
            <li key={example.src} className="min-w-0">
              <div
                className={cn(
                  "relative aspect-square overflow-hidden rounded-xl border bg-muted",
                  example.good
                    ? "border-emerald-600/35 dark:border-emerald-500/35"
                    : "border-red-600/35 dark:border-red-500/35",
                )}
              >
                <Image
                  src={example.src}
                  alt={example.alt}
                  fill
                  sizes="(max-width: 640px) 22vw, 125px"
                  className="object-cover"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-1 right-1 grid size-5 place-items-center rounded-full text-white shadow-xs",
                    example.good ? "bg-emerald-700" : "bg-red-600",
                  )}
                >
                  {example.good ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : (
                    <X className="size-3" strokeWidth={3} />
                  )}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <div className={cn("flex w-full flex-col gap-3", showViewfinder && "mx-auto max-w-[260px]")}>
        <div
          className={cn(
            "relative overflow-hidden rounded-2xl border border-border",
            showViewfinder
              ? "aspect-square bg-muted"
              : "flex flex-col items-center gap-4 bg-card p-5 text-center",
          )}
        >
          <video
            ref={video}
            aria-label="Live selfie camera"
            className="size-full object-cover"
            hidden={mode !== "live"}
            autoPlay
            muted
            playsInline
            onCanPlay={() => setReady(true)}
          />
          {!showViewfinder ? (
            <>
              <div className="space-y-2">
                <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
                  <Camera className="size-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">Take your verification selfie</p>
              </div>
              <Button
                type="button"
                size="lg"
                className={cameraButtonClasses}
                {...errorAttributes}
                onClick={startCamera}
              >
                Open camera
              </Button>
            </>
          ) : mode === "opening" || mode === "capturing" ? (
            <div className="grid size-full place-content-center p-6 text-center text-sm text-muted-foreground">
              {mode === "opening" ? "Opening camera…" : "Capturing…"}
            </div>
          ) : mode !== "live" && selfie ? (
            previewUnavailable ? (
              <div className="grid size-full place-content-center p-6 text-center text-sm text-muted-foreground">
                Your private selfie is saved, but its preview couldn’t be loaded.
              </div>
            ) : (
              <ProfilePhoto
                photo={selfie}
                alt="Your private verification selfie"
                onError={() => {
                  if (selfie.url) setFailedPreviewUrl(selfie.url);
                }}
              />
            )
          ) : null}
        </div>
        {showViewfinder && (
          <div className="flex flex-col items-center gap-2">
            {mode === "idle" ? (
              <Button
                type="button"
                variant="outline"
                className={cameraButtonClasses}
                {...errorAttributes}
                onClick={startCamera}
              >
                <RotateCcw aria-hidden="true" />
                Retake selfie
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  className={cameraButtonClasses}
                  {...errorAttributes}
                  disabled={mode !== "live" || !ready}
                  onClick={takeSelfie}
                >
                  <Camera aria-hidden="true" />
                  {mode === "opening"
                    ? "Opening camera…"
                    : mode === "capturing"
                      ? "Capturing…"
                      : "Take selfie"}
                </Button>
                <Button type="button" variant="ghost" className="min-h-11" onClick={cancelCamera}>
                  Cancel
                </Button>
              </>
            )}
          </div>
        )}
        <FieldError id="selfie-camera-error" message={message} />
      </div>
    </div>
  );
}
