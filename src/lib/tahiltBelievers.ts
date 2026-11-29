"use client";

import type { BelieverCategory, BelieverInput } from "@/data/believerOptions";

import { apiFetch } from "./apiClient";

export type Believer = BelieverInput & {
  id: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
};

const BASE = "/api/tahilt/believers";

export const listBelievers = (category: BelieverCategory) =>
  apiFetch<{ believers: Believer[] }>(`${BASE}?category=${category}`).then((data) => data.believers);

export const createBeliever = (input: BelieverInput) =>
  apiFetch<{ believer: Believer }>(BASE, { method: "POST", body: input }).then((data) => data.believer);

export const updateBeliever = (id: string, input: BelieverInput) =>
  apiFetch<{ believer: Believer }>(`${BASE}/${id}`, { method: "PATCH", body: input }).then(
    (data) => data.believer
  );

export const deleteBeliever = (id: string) => apiFetch(`${BASE}/${id}`, { method: "DELETE" });
