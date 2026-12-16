import * as Application from "expo-application";
import Constants from "expo-constants";
import { router } from "expo-router";
import { createSessionActions } from "@/lib/auth/session";
import { createTokenStore } from "@/lib/auth/token-store";
import { createApiClient } from "./client";
import { API_URL } from "./config";
import { queryClient } from "./query-client";

const tokens = createTokenStore();

/** The one API client of the app. */
export const api = createApiClient({
  baseUrl: API_URL,
  // Not the native version: in Expo Go that would be the version of Expo Go.
  appVersion: Constants.expoConfig?.version ?? "0.0.0",
  deviceId: Application.getAndroidId(),
  tokens,
  onUpdateRequired: () => router.replace("/update-required"),
  onSignedOut: () => queryClient.clear(),
});

export const session = createSessionActions(api, tokens);
