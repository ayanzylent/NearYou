"use client";

import { Camera, Hand, LockKeyhole, RotateCcw } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useOnboardingDraft } from "./onboarding-draft";
import { FieldError } from "./onboarding-fields";
import { PhotoPreview } from "./onboarding-media";

const cameraButtonClasses = "h-auto min-h-11 w-full py-2 whitespace-normal";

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

export function SelfieFields({ error }: { error?: string }) {
  const { draft, update } = useOnboardingDraft();
  const selfie = draft.verificationSelfie;
  const hasSelfie = Boolean(selfie) || draft.hasSavedSelfie;
  const [mode, setMode] = useState<"idle" | "opening" | "live" | "capturing">("idle");
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef<AbortController | null>(null);

  const releaseCamera = useCallback(() => {
    stopTracks(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const cancelCamera = useCallback(() => {
    request.current?.abort();
    request.current = null;
    releaseCamera();
    setMode("idle");
    setReady(false);
  }, [releaseCamera]);

  useEffect(() => {
    window.addEventListener("pagehide", cancelCamera);
    return () => {
      window.removeEventListener("pagehide", cancelCamera);
      request.current?.abort();
      releaseCamera();
    };
  }, [cancelCamera, releaseCamera]);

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
    setMode("opening");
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
      setMode("live");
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
    setMode("capturing");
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
        verificationSelfie: new File([blob], "verification-selfie.jpg", { type: "image/jpeg" }),
      });
    } catch {
      if (!operation.signal.aborted) {
        setCameraError("Couldn’t capture the selfie. Open the camera and try again.");
      }
    } finally {
      if (!operation.signal.aborted) cancelCamera();
    }
  }

  const showGuide = mode === "live" || !hasSelfie;
  const message = cameraError || error;
  const errorAttributes = {
    "aria-invalid": Boolean(message),
    "aria-describedby": message ? "selfie-camera-error" : undefined,
  };

  return (
    <div className="mx-auto flex w-full max-w-[320px] flex-col gap-4">
      <div className="relative aspect-[1.05] overflow-hidden rounded-xl bg-muted">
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
        {mode !== "live" &&
          (selfie ? (
            <PhotoPreview file={selfie} alt="Your private verification selfie" />
          ) : draft.hasSavedSelfie ? (
            <div className="grid size-full place-content-center p-6 text-center text-muted-foreground">
              Your private selfie is saved.
            </div>
          ) : (
            <Image
              src="/images/member-selfie.jpg"
              alt="Example of the selfie pose"
              width={480}
              height={600}
              className="size-full object-cover object-[center_35%] brightness-75"
            />
          ))}
        <Badge
          variant="secondary"
          className="absolute top-3 left-3 gap-1 rounded-md bg-black/55 px-2 py-1 text-white"
        >
          <LockKeyhole aria-hidden="true" />
          {showGuide ? "POSE GUIDE" : "PRIVATE PHOTO"}
        </Badge>
        {showGuide && (
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute top-[18%] left-[27%] h-[54%] w-[46%] rounded-xl border-2 border-dashed border-white/85" />
            <Hand className="absolute top-[34%] right-[8%] size-9 text-white" strokeWidth={1.35} />
          </div>
        )}
      </div>
      <div className="flex flex-col items-center gap-2">
        {mode === "idle" ? (
          <Button
            type="button"
            variant="outline"
            className={cameraButtonClasses}
            {...errorAttributes}
            onClick={startCamera}
          >
            {hasSelfie ? <RotateCcw aria-hidden="true" /> : <Camera aria-hidden="true" />}
            {hasSelfie ? "Retake selfie" : "Open camera"}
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
      <FieldError id="selfie-camera-error" message={message} />
    </div>
  );
}
