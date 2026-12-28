import React from "react";
import { isNkCompany } from "@/lib/nkLogo";
import { DEFAULT_SIGNATORY, type MovementOrderCompany } from "@/lib/movementOrder";

/** "For <company>", the stamp and signature, then the signatory. Shared by the movement order and experience certificate. */
export default function CompanySignOff({
  company,
  stamp,
  signatory = DEFAULT_SIGNATORY,
}: {
  company: MovementOrderCompany;
  /** Image data URL. Without it, space is left to sign by hand. */
  stamp: string | null;
  signatory?: string;
}) {
  return (
    <div className="w-[230px] font-bold leading-6">
      <p>For {isNkCompany(company.slug) ? "M/s. N. K. Enterprise" : company.name}</p>
      {stamp ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={stamp} alt="Company stamp and signature" data-print-keep="true" className="my-1 block h-[127px] w-[210px]" />
      ) : (
        <div className="h-16" />
      )}
      <p>{signatory}</p>
    </div>
  );
}
