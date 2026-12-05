import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards, authorizeRoles } from "../../middleware/permissions.middleware.js";
import { response, revisionHeaders, revisionWriteDocs } from "../../schemas/http.js";
import {
  getOnboardingSnapshot,
  saveOnboardingDetails,
  saveOnboardingPhotos,
  submitOnboardingProfile,
} from "./onboarding.controller.js";
import { createOnboardingSchemas } from "./onboarding.schema.js";

const tags = ["Onboarding"];

export const onboardingRoutes: FastifyPluginAsync = async (app) => {
  const { detailsBody, photosBody, submitBody, onboardingSnapshot, reviewSummary } =
    createOnboardingSchemas(app.constants);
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
    addAuthGuards(
      activeMember,
      ["member"],
      activeMember.constants.account.unrestrictedMemberStates,
    );
    const drafts = activeMember.withTypeProvider<TypeBoxTypeProvider>();
    drafts.put(
      "/details",
      {
        config: revisionWriteDocs,
        schema: { tags, headers: revisionHeaders, body: detailsBody, response: snapshotResponse },
      },
      saveOnboardingDetails,
    );
    drafts.put(
      "/photos",
      {
        config: revisionWriteDocs,
        schema: { tags, headers: revisionHeaders, body: photosBody, response: snapshotResponse },
      },
      saveOnboardingPhotos,
    );
    drafts.post(
      "/submit",
      {
        config: revisionWriteDocs,
        preValidation: async (request) => {
          request.body ??= {};
        },
        schema: {
          tags,
          headers: revisionHeaders,
          body: submitBody,
          response: response(reviewSummary),
        },
      },
      submitOnboardingProfile,
    );
  });
};
