"use client";

import MyAbstracts from "@/components/abstract-workflow/my-abstracts";
import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";

export default function MyAbstractsPage() {
  return <MyAbstracts abstracts={useQuery(api.abstracts.listMine)} />;
}
