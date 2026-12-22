"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellOff, BookMarked, Hash, Plus, X } from "lucide-react";

import Checkbox from "@/components/form/input/Checkbox";
import { Modal } from "@/components/ui/modal";
import { aimags as aimagOptions } from "@/data/profileOptions";
import {
  setUserCanCode,
  setUserCanNotify,
  setUserCanWordPost,
  setUserChurchInfo,
  type AppUser,
} from "@/lib/users";

const MAX_CALLINGS = 5;

type ChurchInfoModalProps = {
  user: AppUser | null;
  onClose: () => void;
  onSaved: (
    uid: string,
    patch: {
      aimags: string[];
      callings: string[];
      can_notify: boolean;
      can_code: boolean;
      can_word_post: boolean;
    }
  ) => void;
};

/** Тухайн хэрэглэгчийн дуудлага, аймаг, мэдэгдэл илгээх ба Кодчиллын эрхийг оноох админы цонх. */
export default function ChurchInfoModal({
  user,
  onClose,
  onSaved,
}: ChurchInfoModalProps) {
  const [aimags, setAimags] = useState<string[]>([]);
  const [callings, setCallings] = useState<string[]>([]);
  const [canNotify, setCanNotify] = useState(false);
  const [canCode, setCanCode] = useState(false);
  const [canWordPost, setCanWordPost] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      setAimags(user.aimags);
      setCallings(user.callings);
      setCanNotify(user.can_notify);
      setCanCode(user.can_code);
      setCanWordPost(user.can_word_post);
      setDraft("");
      setError("");
    }
  }, [user]);

  const toggleAimag = (value: string, checked: boolean) => {
    setAimags((prev) =>
      checked ? [...prev, value] : prev.filter((item) => item !== value)
    );
  };

  const addCalling = (event: React.FormEvent) => {
    event.preventDefault();

    const value = draft.trim();
    if (!value || callings.includes(value)) return;
    if (callings.length >= MAX_CALLINGS) {
      setError(`Дуудлага дээд тал нь ${MAX_CALLINGS} байна.`);
      return;
    }

    setCallings((prev) => [...prev, value]);
    setDraft("");
    setError("");
  };

  const removeCalling = (value: string) => {
    setCallings((prev) => prev.filter((item) => item !== value));
  };

  const handleSave = async () => {
    if (!user) return;

    setSaving(true);
    setError("");

    try {
      await Promise.all([
        setUserChurchInfo(user.uid, { aimags, callings }),
        canNotify !== user.can_notify
          ? setUserCanNotify(user.uid, canNotify)
          : Promise.resolve(),
        canCode !== user.can_code ? setUserCanCode(user.uid, canCode) : Promise.resolve(),
        canWordPost !== user.can_word_post
          ? setUserCanWordPost(user.uid, canWordPost)
          : Promise.resolve(),
      ]);
      onSaved(user.uid, {
        aimags,
        callings,
        can_notify: canNotify,
        can_code: canCode,
        can_word_post: canWordPost,
      });
      onClose();
    } catch (err) {
      console.error("Чуулганы мэдээлэл хадгалахад алдаа гарлаа:", err);
      setError(err instanceof Error ? err.message : "Хадгалахад алдаа гарлаа.");
    } finally {
      setSaving(false);
    }
  };

  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(" ") ||
      "Нэр оруулаагүй"
    : "";

  return (
    <Modal isOpen={!!user} onClose={onClose} className="max-w-lg p-6">
      <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">
        Чуулганы мэдээлэл
      </h3>
      <p className="mt-0.5 text-theme-sm text-gray-500 dark:text-gray-400">
        {fullName}
      </p>

      <div className="mt-5">
        <p className="mb-2 text-theme-sm font-medium text-gray-700 dark:text-gray-300">
          Аймаг
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {aimagOptions.map((option) => (
            <Checkbox
              key={option.value}
              id={`aimag-${option.value}`}
              label={option.label}
              checked={aimags.includes(option.value)}
              onChange={(checked) => toggleAimag(option.value, checked)}
            />
          ))}
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-2 text-theme-sm font-medium text-gray-700 dark:text-gray-300">
          Дуудлага (дээд тал нь {MAX_CALLINGS})
        </p>

        <ul className="flex flex-wrap gap-2">
          {callings.map((calling) => (
            <li key={calling}>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 py-1 pl-3 pr-1.5 text-theme-xs font-medium text-accent-700 dark:bg-accent-500/15 dark:text-accent-300">
                {calling}
                <button
                  type="button"
                  onClick={() => removeCalling(calling)}
                  aria-label={`«${calling}» дуудлагыг хасах`}
                  className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-accent-100 dark:hover:bg-accent-500/25"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </span>
            </li>
          ))}
        </ul>

        <form onSubmit={addCalling} className="mt-3 flex gap-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Жишээ нь: Магтаалын багийн ахлагч"
            maxLength={100}
            disabled={callings.length >= MAX_CALLINGS}
            className="h-10 min-w-[200px] flex-1 rounded-lg border border-gray-200 bg-white px-3.5 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-accent-400 focus:outline-hidden focus:ring-3 focus:ring-accent-500/10 disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/90"
          />
          <button
            type="submit"
            disabled={!draft.trim() || callings.length >= MAX_CALLINGS}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 text-theme-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            Нэмэх
          </button>
        </form>
      </div>

      {/* Мэдэгдэл илгээх эрх — нээлттэй/хаалттайг үгээр нь ч харуулна */}
      <div className="mt-5 flex items-center gap-3 rounded-lg border border-gray-200 p-3 dark:border-white/10">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            canNotify
              ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
              : "bg-gray-100 text-gray-400 dark:bg-white/10 dark:text-gray-500"
          }`}
        >
          {canNotify ? (
            <Bell className="h-4 w-4" strokeWidth={1.8} />
          ) : (
            <BellOff className="h-4 w-4" strokeWidth={1.8} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-theme-sm font-medium text-gray-800 dark:text-white/90">
            Мэдэгдэл илгээх эрх
          </p>
          <p className="text-theme-xs text-gray-500 dark:text-gray-400">
            Аймаг эсвэл тодорхой хүн рүү мэдэгдэл илгээх
          </p>
        </div>

        <span
          className={`text-theme-xs font-semibold ${
            canNotify
              ? "text-success-600 dark:text-success-400"
              : "text-gray-400"
          }`}
        >
          {canNotify ? "Нээлттэй" : "Хаалттай"}
        </span>

        <button
          type="button"
          role="switch"
          aria-checked={canNotify}
          aria-label={`Мэдэгдэл илгээх эрх: ${canNotify ? "нээлттэй" : "хаалттай"}`}
          onClick={() => setCanNotify((prev) => !prev)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-hidden focus-visible:ring-3 focus-visible:ring-accent-500/30 ${
            canNotify ? "bg-success-500" : "bg-gray-300 dark:bg-white/20"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              canNotify ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {/* Эд хөрөнгийн Кодчилол удирдах эрх */}
      <div className="mt-3 flex items-center gap-3 rounded-lg border border-gray-200 p-3 dark:border-white/10">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            canCode
              ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
              : "bg-gray-100 text-gray-400 dark:bg-white/10 dark:text-gray-500"
          }`}
        >
          <Hash className="h-4 w-4" strokeWidth={1.8} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-theme-sm font-medium text-gray-800 dark:text-white/90">
            Кодчилол удирдах эрх
          </p>
          <p className="text-theme-xs text-gray-500 dark:text-gray-400">
            Эд хөрөнгийн Байршлын ангилал, Төрөл, Нэр ба үсгийг нэмэх, засах, устгах
          </p>
        </div>

        <span
          className={`text-theme-xs font-semibold ${
            canCode ? "text-success-600 dark:text-success-400" : "text-gray-400"
          }`}
        >
          {canCode ? "Нээлттэй" : "Хаалттай"}
        </span>

        <button
          type="button"
          role="switch"
          aria-checked={canCode}
          aria-label={`Кодчилол удирдах эрх: ${canCode ? "нээлттэй" : "хаалттай"}`}
          onClick={() => setCanCode((prev) => !prev)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-hidden focus-visible:ring-3 focus-visible:ring-accent-500/30 ${
            canCode ? "bg-success-500" : "bg-gray-300 dark:bg-white/20"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              canCode ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {/* Үгийн үйлчлэлд (Үгийн цаг, Гарын авлага) нийтлэл оруулах эрх */}
      <div className="mt-3 flex items-center gap-3 rounded-lg border border-gray-200 p-3 dark:border-white/10">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            canWordPost
              ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
              : "bg-gray-100 text-gray-400 dark:bg-white/10 dark:text-gray-500"
          }`}
        >
          <BookMarked className="h-4 w-4" strokeWidth={1.8} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-theme-sm font-medium text-gray-800 dark:text-white/90">
            Үгийн үйлчлэлд нийтлэх эрх
          </p>
          <p className="text-theme-xs text-gray-500 dark:text-gray-400">
            Үгийн цаг болон өөрийн аймгийн Гарын авлагад мэдээлэл оруулах
          </p>
        </div>

        <span
          className={`text-theme-xs font-semibold ${
            canWordPost ? "text-success-600 dark:text-success-400" : "text-gray-400"
          }`}
        >
          {canWordPost ? "Нээлттэй" : "Хаалттай"}
        </span>

        <button
          type="button"
          role="switch"
          aria-checked={canWordPost}
          aria-label={`Үгийн үйлчлэлд нийтлэх эрх: ${canWordPost ? "нээлттэй" : "хаалттай"}`}
          onClick={() => setCanWordPost((prev) => !prev)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-hidden focus-visible:ring-3 focus-visible:ring-accent-500/30 ${
            canWordPost ? "bg-success-500" : "bg-gray-300 dark:bg-white/20"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              canWordPost ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {error && (
        <p className="mt-4 text-theme-xs text-error-600 dark:text-error-400">
          {error}
        </p>
      )}

      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-accent-600 px-4 py-2.5 text-theme-sm font-medium text-white transition-colors hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Хадгалж байна..." : "Хадгалах"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-theme-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300"
        >
          Цуцлах
        </button>
      </div>
    </Modal>
  );
}
