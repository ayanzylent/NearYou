"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { memberApi } from "@/lib/member-api";

export type ReviewMediaView = { id: string; url: string; expiresAt: string };

type RefreshedReviewMedia = {
  profilePicture?: ReviewMediaView;
  media: ReviewMediaView[];
  verificationSelfie?: ReviewMediaView;
};

type ReviewImageItem = {
  label: string;
  media?: ReviewMediaView;
};

export function ReviewMediaGrid({
  reviewId,
  initialMedia,
}: {
  reviewId: string;
  initialMedia: RefreshedReviewMedia;
}) {
  const [media, setMedia] = useState(initialMedia);
  const [failedUrls, setFailedUrls] = useState(() => new Set<string>());
  const attemptedRefresh = useRef(new Set<string>());
  const activeRefresh = useRef<Promise<boolean> | null>(null);

  async function recoverUrl(failedUrl: string) {
    if (attemptedRefresh.current.has(failedUrl)) {
      setFailedUrls((current) => new Set(current).add(failedUrl));
      return;
    }
    attemptedRefresh.current.add(failedUrl);
    if (!activeRefresh.current) {
      activeRefresh.current = memberApi<RefreshedReviewMedia>(
        `admin/reviews/${encodeURIComponent(reviewId)}`,
      )
        .then((latest) => {
          setMedia({
            profilePicture: latest.profilePicture,
            media: latest.media,
            verificationSelfie: latest.verificationSelfie,
          });
          return true;
        })
        .catch(() => false)
        .finally(() => {
          activeRefresh.current = null;
        });
    }
    const refreshed = await activeRefresh.current;
    if (!refreshed) {
      setFailedUrls((current) => new Set(current).add(failedUrl));
    }
  }

  const images: ReviewImageItem[] = [
    { label: "Profile picture", media: media.profilePicture },
    ...media.media.map((item, index) => ({ label: `Gallery photo ${index + 1}`, media: item })),
    { label: "Private verification selfie", media: media.verificationSelfie },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {images.map(
        ({ media: item, label }) =>
          item && (
            <figure key={item.id} className="grid gap-2">
              <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
                {failedUrls.has(item.url) ? (
                  <div className="grid size-full place-content-center p-4 text-center text-sm text-muted-foreground">
                    Preview couldn’t be loaded.
                  </div>
                ) : (
                  <Image
                    key={item.url}
                    src={item.url}
                    alt={label}
                    fill
                    unoptimized
                    referrerPolicy="no-referrer"
                    className="object-contain"
                    onError={() => void recoverUrl(item.url)}
                  />
                )}
              </div>
              <figcaption className="text-sm text-muted-foreground">{label}</figcaption>
            </figure>
          ),
      )}
    </div>
  );
}
