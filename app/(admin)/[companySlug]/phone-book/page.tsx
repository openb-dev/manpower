"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Phone } from "lucide-react";
import { loadPhoneBook } from "../actions";
import { friendlyPublicError } from "@/lib/publicErrors";

type TabId = "EMPLOYEES" | "NEW" | "SHORTLISTED";

const TAB_TEXT: Record<TabId, { label: string; empty: string }> = {
  EMPLOYEES: { label: "Employees", empty: "No employees found. Add people from Employees first." },
  NEW: { label: "New applicants", empty: "No new applicants found." },
  SHORTLISTED: { label: "Shortlisted", empty: "No shortlisted applicants found." },
};

export default function PhoneBookPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabId>("EMPLOYEES");
  const [tabs, setTabs] = useState<{ id: TabId; count: number }[]>([]);
  const latestLoad = useRef(0);

  function loadData(nextTab: TabId = tab) {
    const loadId = ++latestLoad.current;
    setLoading(true);
    loadPhoneBook(companySlug, { tab: nextTab, search })
      .then((data) => {
        if (loadId !== latestLoad.current) return;
        setRows(data.rows || []);
        setTabs(data.tabs || []);
        setError("");
      })
      .catch((err) => {
        if (loadId !== latestLoad.current) return;
        setRows([]);
        setError(friendlyPublicError(err.message || "Phone book could not be loaded."));
      })
      .finally(() => {
        if (loadId === latestLoad.current) setLoading(false);
      });
  }

  function openTab(nextTab: TabId) {
    setTab(nextTab);
    loadData(nextTab);
  }

  useEffect(() => {
    if (companySlug) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
            <Phone className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Phone book
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">Phone book</h1>
          <p className="text-sm text-slate-500">
            Photo, name, job, phone, WhatsApp, site, email, address and reference.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            placeholder="Search name, phone or site..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg w-full sm:w-56 bg-white min-h-10"
          />
          <button
            type="button"
            onClick={() => loadData()}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg"
          >
            Search
          </button>
        </div>
      </div>

      {tabs.length > 1 ? (
        <div role="tablist" aria-label="Phone book lists" className="flex flex-wrap gap-1 border-b border-slate-300">
          {tabs.map(({ id, count }) => {
            const active = id === tab;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => openTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2 min-h-10 text-sm font-bold whitespace-nowrap border-b-2 -mb-px transition ${
                  active
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
                }`}
              >
                {TAB_TEXT[id].label}
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded ${active ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"}`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : (
        <div className="overflow-x-auto border border-slate-300 bg-white rounded-xl shadow-sm">
          <table className="min-w-[1100px] w-full text-left text-xs text-slate-800 border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 p-2 w-12 text-center">Sl.</th>
                <th className="border border-slate-300 p-2 w-16 text-center">Image</th>
                <th className="border border-slate-300 p-2">Name</th>
                <th className="border border-slate-300 p-2">Job Category / Designation</th>
                <th className="border border-slate-300 p-2">Phone No</th>
                <th className="border border-slate-300 p-2">WhatsApp Number</th>
                <th className="border border-slate-300 p-2">Site / Location</th>
                <th className="border border-slate-300 p-2">Email</th>
                <th className="border border-slate-300 p-2">Address</th>
                <th className="border border-slate-300 p-2">Reference</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="border border-slate-300 p-8 text-center text-slate-400">
                    {TAB_TEXT[tab].empty}
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <tr key={row.id} className="hover:bg-blue-50/40 align-top">
                    <td className="border border-slate-300 p-2 text-center">{i + 1}</td>
                    <td className="border border-slate-300 p-2 text-center">
                      {row.photoData ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={row.photoData}
                          alt={row.name}
                          className="h-10 w-10 rounded-full object-cover mx-auto border border-slate-200"
                        />
                      ) : (
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-500 mx-auto">
                          {String(row.name || "?").slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </td>
                    <td className="border border-slate-300 p-2 font-semibold">
                      {row.name}
                      {row.code ? (
                        <span className="block text-[10px] font-mono text-slate-500">{row.code}</span>
                      ) : null}
                    </td>
                    <td className="border border-slate-300 p-2">{row.designation || "—"}</td>
                    <td className="border border-slate-300 p-2 font-mono whitespace-nowrap">
                      {row.phone ? (
                        <a href={`tel:${row.phone}`} className="text-blue-700 hover:underline">
                          {row.phone}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="border border-slate-300 p-2 font-mono whitespace-nowrap">
                      {row.whatsapp ? (
                        <a
                          href={`https://wa.me/91${row.whatsapp}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-700 hover:underline"
                        >
                          {row.whatsapp}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="border border-slate-300 p-2">{row.siteLocation || "—"}</td>
                    <td className="border border-slate-300 p-2 break-all">{row.email || "—"}</td>
                    <td className="border border-slate-300 p-2">{row.address || "—"}</td>
                    <td className="border border-slate-300 p-2">{row.reference || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
