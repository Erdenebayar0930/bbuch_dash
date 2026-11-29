"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Phone, Plus, Search, Trash2, UserRound } from "lucide-react";

import { useUser } from "@/app/(auth)/UserProvider";
import SettingsField from "@/components/settings/SettingsField";
import SettingsSelect from "@/components/settings/SettingsSelect";
import { Modal } from "@/components/ui/modal";
import {
  CONTACT_RELATIONS,
  ageOf,
  categoryLabel,
  needsContact,
  readBeliever,
  type BelieverCategory,
  type BelieverInput,
} from "@/data/believerOptions";
import { genders } from "@/data/profileOptions";
import { isAdminRole } from "@/lib/permissions";
import {
  createBeliever,
  deleteBeliever,
  listBelievers,
  updateBeliever,
  type Believer,
} from "@/lib/tahiltBelievers";

const empty = (category: BelieverCategory): BelieverInput => ({
  category,
  lastName: "",
  firstName: "",
  birthDate: "",
  gender: "",
  phone: "",
  address: "",
  contactName: "",
  contactRelation: "",
  contactPhone: "",
});

const fullName = (item: { lastName: string; firstName: string }) =>
  [item.lastName, item.firstName].filter(Boolean).join(" ");

const genderLabel = (value: string) => genders.find((item) => item.value === value)?.label ?? "";

/**
 * Тахилт дахь чуулганы итгэгчдийн бүртгэл — нэг ангиллын (таб) жагсаалт,
 * хайлт, нэмэх/засах цонх. Хүүхдэд холбоо барих хүний мэдээлэл заавал.
 */
export default function BelieverRegistry({ category }: { category: BelieverCategory }) {
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.role);
  const withContact = needsContact(category);

  const [items, setItems] = useState<Believer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  /** null — хаалттай, "new" — шинэ, эсвэл засах бүртгэл */
  const [editing, setEditing] = useState<Believer | "new" | null>(null);
  const [form, setForm] = useState<BelieverInput>(() => empty(category));
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await listBelievers(category));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ачаалахад алдаа гарлаа.");
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) =>
      [fullName(item), item.phone, item.address, item.contactName, item.contactPhone]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    );
  }, [items, query]);

  const openForm = (target: Believer | "new") => {
    setEditing(target);
    setFormError("");
    setForm(target === "new" ? empty(category) : { ...empty(category), ...target, category });
  };

  const set = <K extends keyof BelieverInput>(key: K, value: BelieverInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    // Сервертэй ижил шалгалт — алдааг хадгалахаас өмнө харуулна
    const parsed = readBeliever(form);
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      if (editing === "new") {
        const created = await createBeliever(parsed.value);
        setItems((prev) => [...prev, created].sort((a, b) => fullName(a).localeCompare(fullName(b), "mn")));
      } else if (editing) {
        const updated = await updateBeliever(editing.id, parsed.value);
        setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      }
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Хадгалахад алдаа гарлаа.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: Believer) => {
    if (!window.confirm(`${fullName(item)} — бүртгэлийг устгах уу?`)) return;
    try {
      await deleteBeliever(item.id);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Устгахад алдаа гарлаа.");
    }
  };

  const canDelete = (item: Believer) => isAdmin || item.createdBy === user?.uid;

  const iconButton =
    "flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5";

  const birth = (item: Believer) => {
    if (!item.birthDate) return "—";
    const age = ageOf(item.birthDate);
    return age === null ? item.birthDate : `${item.birthDate} (${age})`;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Нэр, утас, хаягаар хайх"
            className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-accent-400 focus:outline-hidden dark:border-white/10 dark:bg-white/[0.03] dark:text-white/90"
          />
        </div>
        <p className="text-theme-sm text-gray-500 dark:text-gray-400">
          Нийт <span className="font-semibold text-gray-800 dark:text-white/90">{items.length}</span>
        </p>
        <button
          type="button"
          onClick={() => openForm("new")}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg bg-accent-600 px-4 text-theme-sm font-medium text-white transition-colors hover:bg-accent-700"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Бүртгэл нэмэх
        </button>
      </div>

      {error && (
        <p className="rounded-lg bg-error-50 px-4 py-3 text-theme-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">
          {error}
        </p>
      )}

      {loading && items.length === 0 && (
        <p className="py-8 text-center text-theme-sm text-gray-500">Ачаалж байна...</p>
      )}

      {!loading && !error && shown.length === 0 && (
        <p className="surface px-4 py-10 text-center text-theme-sm text-gray-400">
          {items.length === 0
            ? `${categoryLabel(category)} ангилалд бүртгэл алга. «Бүртгэл нэмэх» дарж эхлээрэй.`
            : "Хайлтад тохирох бүртгэл олдсонгүй."}
        </p>
      )}

      {shown.length > 0 && (
        <>
          {/* Том дэлгэц — хүснэгт */}
          <div className="surface hidden overflow-x-auto md:block">
            <table className="w-full text-left text-theme-sm">
              <thead className="border-b border-gray-100 text-theme-xs uppercase text-gray-500 dark:border-white/5 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3 font-medium">№</th>
                  <th className="px-4 py-3 font-medium">Овог нэр</th>
                  <th className="px-4 py-3 font-medium">Төрсөн огноо (нас)</th>
                  <th className="px-4 py-3 font-medium">Хүйс</th>
                  <th className="px-4 py-3 font-medium">Утас</th>
                  <th className="px-4 py-3 font-medium">Хаяг</th>
                  {withContact && <th className="px-4 py-3 font-medium">Холбоо барих хүн</th>}
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {shown.map((item, index) => (
                  <tr
                    key={item.id}
                    className="border-b border-gray-100 align-top last:border-0 dark:border-white/5"
                  >
                    <td className="px-4 py-3 text-gray-400">{index + 1}</td>
                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-white/90">{fullName(item)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-700 dark:text-gray-300">{birth(item)}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{genderLabel(item.gender) || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-700 dark:text-gray-300">
                      {item.phone ? <a href={`tel:${item.phone}`} className="hover:underline">{item.phone}</a> : "—"}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-gray-700 dark:text-gray-300">{item.address || "—"}</td>
                    {withContact && (
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                        <p className="font-medium">
                          {item.contactName}
                          {item.contactRelation && (
                            <span className="font-normal text-gray-500"> · {item.contactRelation}</span>
                          )}
                        </p>
                        {item.contactPhone && (
                          <a href={`tel:${item.contactPhone}`} className="text-theme-xs hover:underline">
                            {item.contactPhone}
                          </a>
                        )}
                      </td>
                    )}
                    <td className="px-2 py-2">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => openForm(item)} aria-label="Засах" title="Засах" className={iconButton}>
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                        </button>
                        {canDelete(item) && (
                          <button
                            type="button"
                            onClick={() => remove(item)}
                            aria-label="Устгах"
                            title="Устгах"
                            className={`${iconButton} hover:text-error-600`}
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Утас — карт */}
          <ul className="flex flex-col gap-3 md:hidden">
            {shown.map((item) => (
              <li key={item.id} className="surface p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-600 dark:bg-accent-500/10 dark:text-accent-400">
                    <UserRound className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 dark:text-white/90">{fullName(item)}</p>
                    <p className="text-theme-xs text-gray-500 dark:text-gray-400">
                      {[birth(item) !== "—" ? birth(item) : "", genderLabel(item.gender)].filter(Boolean).join(" · ") ||
                        "Төрсөн огноо оруулаагүй"}
                    </p>
                  </div>
                  <button type="button" onClick={() => openForm(item)} aria-label="Засах" className={iconButton}>
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                  {canDelete(item) && (
                    <button type="button" onClick={() => remove(item)} aria-label="Устгах" className={iconButton}>
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  )}
                </div>
                <dl className="mt-3 grid gap-1.5 text-theme-sm text-gray-700 dark:text-gray-300">
                  {item.phone && (
                    <a href={`tel:${item.phone}`} className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-gray-400" /> {item.phone}
                    </a>
                  )}
                  {item.address && <p>{item.address}</p>}
                  {withContact && item.contactName && (
                    <p className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/5">
                      <span className="text-theme-xs text-gray-500">Холбоо барих: </span>
                      {item.contactName}
                      {item.contactRelation && ` (${item.contactRelation})`}
                      {item.contactPhone && (
                        <>
                          {" · "}
                          <a href={`tel:${item.contactPhone}`}>{item.contactPhone}</a>
                        </>
                      )}
                    </p>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      <Modal isOpen={editing !== null} onClose={() => !saving && setEditing(null)} className="max-w-2xl p-0">
        <form
          className="p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <h3 className="pr-12 text-lg font-semibold text-gray-900 dark:text-white">
            {editing === "new" ? "Бүртгэл нэмэх" : "Бүртгэл засах"} — {categoryLabel(category)}
          </h3>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <SettingsField id="b-last" label="Овог" value={form.lastName} onChange={(v) => set("lastName", v)} />
            <SettingsField id="b-first" label="Нэр *" value={form.firstName} onChange={(v) => set("firstName", v)} />
            <SettingsField
              id="b-birth"
              label="Төрсөн огноо"
              type="date"
              value={form.birthDate}
              onChange={(v) => set("birthDate", v)}
            />
            <SettingsSelect
              id="b-gender"
              label="Хүйс"
              value={form.gender}
              options={genders}
              onChange={(v) => set("gender", v === "male" || v === "female" ? v : "")}
            />
            <SettingsField id="b-phone" label="Утас" type="tel" value={form.phone} onChange={(v) => set("phone", v)} />
            <SettingsField
              id="b-address"
              label="Хаяг"
              value={form.address}
              placeholder="Дүүрэг, хороо, байр, тоот"
              onChange={(v) => set("address", v)}
            />
          </div>

          {withContact && (
            <fieldset className="mt-5 rounded-xl border border-gray-200 p-4 dark:border-white/10">
              <legend className="px-1 text-theme-sm font-semibold text-gray-800 dark:text-white/90">
                Холбоо барих хүн
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <SettingsField
                  id="b-contact-name"
                  label="Овог нэр *"
                  value={form.contactName}
                  onChange={(v) => set("contactName", v)}
                />
                <div>
                  <label htmlFor="b-contact-rel" className="mb-1.5 block text-theme-sm font-medium text-gray-700 dark:text-gray-300">
                    Хэн болох
                  </label>
                  <input
                    id="b-contact-rel"
                    list="b-contact-relations"
                    value={form.contactRelation}
                    placeholder="Ээж, аав, асран хамгаалагч…"
                    onChange={(event) => set("contactRelation", event.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-200 bg-white px-4 text-theme-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-accent-400 focus:outline-hidden focus:ring-3 focus:ring-accent-500/10 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/90"
                  />
                  <datalist id="b-contact-relations">
                    {CONTACT_RELATIONS.map((relation) => (
                      <option key={relation} value={relation} />
                    ))}
                  </datalist>
                </div>
                <SettingsField
                  id="b-contact-phone"
                  label="Утас *"
                  type="tel"
                  value={form.contactPhone}
                  onChange={(v) => set("contactPhone", v)}
                />
              </div>
            </fieldset>
          )}

          {formError && (
            <p className="mt-4 rounded-lg bg-error-50 px-3 py-2 text-theme-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">
              {formError}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              disabled={saving}
              className="h-10 rounded-lg border border-gray-200 bg-white px-4 text-theme-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300"
            >
              Болих
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-accent-600 px-5 text-theme-sm font-medium text-white hover:bg-accent-700 disabled:opacity-50"
            >
              {saving ? "Хадгалж байна..." : "Хадгалах"}
            </button>
          </div>
          <p className="mt-3 text-theme-xs text-gray-400">* — заавал бөглөх талбар</p>
        </form>
      </Modal>
    </div>
  );
}
