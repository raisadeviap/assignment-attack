"use client";

import React from "react";
import PublicLayout from "@/components/public/PublicLayout";
import StylePageContent from "@/components/public/StylePageContent";

// Kept for existing links: /style-ai shows the same Levana Style AI page as /style.
export default function StyleAiPage(): React.JSX.Element {
  return (
    <PublicLayout>
      <StylePageContent />
    </PublicLayout>
  );
}
