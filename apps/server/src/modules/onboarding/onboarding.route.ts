import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards, authorizeRoles } from "../../middleware/permissions.middleware.js";
import { imageResponse, response, revisionHeaders, revisionWriteDocs } from "../../schemas/http.js";
import {
  getOnboardingSnapshot,
  readOwnerImage,
  saveOnboardingDetails,
  submitOnboardingProfile,
  updateOnboardingGallery,
} from "./onboarding.controller.js";
import { createOnboardingSchemas, ownerImageParams } from "./onboarding.schema.js";

const tags = ["Onboarding"];

export const onboardingRoutes: FastifyPluginAsync = async (app) => {
  const { detailsBody, galleryBody, onboardingSnapshot, reviewSummary } = createOnboardingSchemas(
    app.constants,
  );
  const snapshotResponse = response(onboardingSnapshot);

  await app.register(async (snapshot) => {
    snapshot.addHook("onRequest", authorizeRoles("member"));
    snapshot.withTypeProvider<TypeBoxTypeProvider>().get(
      "/",
      {
        prefixTrailingSlash: "no-slash",
        schema: { tags, response: snapshotResponse },
      },
      getOnboardingSnapshot,
    );
  });
  await app.register(async (activeMember) => {
    addAuthGuards(activeMember, ["member"], activeMember.constants.account.unrestrictedMemberStates);
    const drafts = activeMember.withTypeProvider<TypeBoxTypeProvider>();
    drafts.get(
      "/media/:media",
      { schema: { tags, params: ownerImageParams, response: imageResponse } },
      readOwnerImage,
    );
    drafts.put(
      "/details",
      {
        config: revisionWriteDocs,
        schema: { tags, headers: revisionHeaders, body: detailsBody, response: snapshotResponse },
      },
      saveOnboardingDetails,
    );
    drafts.put(
      "/gallery",
      {
        config: revisionWriteDocs,
        schema: { tags, headers: revisionHeaders, body: galleryBody, response: snapshotResponse },
      },
      updateOnboardingGallery,
    );
    drafts.post(
      "/submit",
      {
        config: revisionWriteDocs,
        schema: { tags, headers: revisionHeaders, response: response(reviewSummary) },
      },
      submitOnboardingProfile,
    );
  });
};
