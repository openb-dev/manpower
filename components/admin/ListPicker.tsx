"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

export type ListPickerOption = { value: string; label: string };

/** Click → option sheet on document.body (not clipped by table overflow). */
export default function ListPicker({
  value,
  options,
  placeholder = "Select",
  disabled,
  onChange,
  className = "",
  buttonClassName = "",
  emptyHint,
  allowCustom = false,
  customPlaceholder = "Type and use",
  searchable = false,
  searchPlaceholder = "Search…",
}: {
  value: string;
  options: ListPickerOption[];
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  className?: string;
  buttonClassName?: string;
  emptyHint?: string;
  /** Allow typing a value that is not in the list. */
  allowCustom?: boolean;
  customPlaceholder?: string;
  /** Show a filter box and filter options by label/value. */
  searchable?: boolean;
  searchPlaceholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [filterText, setFilterText] = useState("");
  const selected = options.find((o) => o.value === value || o.label === value);
  const display = selected?.label || value || "";
  const showFilter = searchable || allowCustom;

  const filtered = useMemo(() => {
    if (!showFilter) return options;
    const q = filterText.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q),
    );
  }, [options, filterText, showFilter]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    // Prefer empty search; only seed free-text when value is a custom (non-option) string.
    const isOptionValue = options.some((o) => o.value === value || o.label === value);
    setFilterText(allowCustom && value && !isOptionValue ? value : "");
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, value, allowCustom, options]);

  function useCustom() {
    onChange(filterText.trim());
    setOpen(false);
  }

  const sheet =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center bg-black/55 p-3"
            role="presentation"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md max-h-[70vh] flex flex-col rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-bold text-slate-900">
                {placeholder}
              </div>
              {showFilter ? (
                <div className="px-3 pt-3 flex gap-2">
                  <input
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && allowCustom) {
                        e.preventDefault();
                        useCustom();
                      }
                    }}
                    placeholder={
                      searchable && allowCustom
                        ? "Search or type a name"
                        : searchable
                          ? searchPlaceholder
                          : customPlaceholder
                    }
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    autoFocus
                  />
                  {allowCustom ? (
                    <button
                      type="button"
                      className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-sm font-bold"
                      onClick={useCustom}
                    >
                      Use
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="overflow-y-auto p-2">
                <button
                  type="button"
                  className="w-full text-left px-3 py-3 rounded-lg text-sm text-slate-500 hover:bg-slate-50"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                >
                  Clear
                </button>
                {filtered.length === 0 ? (
                  <div className="px-3 py-4 text-sm text-amber-700">
                    {emptyHint ||
                      (allowCustom ? "No match. Type above and tap Use." : "No options yet.")}
                  </div>
                ) : (
                  filtered.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`w-full text-left px-3 py-3 rounded-lg text-sm hover:bg-emerald-50 ${
                        value === opt.value || value === opt.label
                          ? "bg-emerald-50 font-bold text-emerald-900"
                          : "text-slate-800"
                      }`}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))
                )}
              </div>
              <div className="p-3 border-t border-slate-200">
                <button
                  type="button"
                  className="w-full min-h-10 rounded-lg border border-slate-300 text-sm font-semibold"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={className}>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!disabled) setOpen(true);
        }}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white text-left hover:border-slate-400 disabled:opacity-50 min-h-10 ${buttonClassName}`}
      >
        <span className={`truncate ${display ? "text-slate-900 font-semibold" : "text-slate-400"}`}>
          {display || placeholder}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
      </button>
      {sheet}
    </div>
  );
}
