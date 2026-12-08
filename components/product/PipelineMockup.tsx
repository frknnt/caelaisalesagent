import { Badge } from "@/components/ui/Badge";

import { Avatar } from "./Avatar";

const stages = [
  {
    name: "Yeni",
    deals: [
      { company: "Orrin Labs", owner: "Agent", next: "Fiyat sordu" },
      { company: "Tavo Retail", owner: "Agent", next: "İlk yanıt gönderildi" },
    ],
  },
  {
    name: "Nitelikli",
    deals: [
      { company: "Halden Studio", owner: "JO", next: "Görüşme Per, 14:00" },
    ],
  },
  {
    name: "Temsilcide",
    deals: [
      { company: "Brightwell", owner: "AK", next: "Güvenlik incelemesi" },
      { company: "Mara & Finch", owner: "JO", next: "Özel koşullar" },
    ],
  },
];

export function PipelineMockup() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {stages.map((stage) => (
        <div key={stage.name} className="rounded-[1.5rem] bg-[#eaecf0] p-2">
          <p className="flex items-center justify-between px-3 py-2 font-medium">
            {stage.name}
            <span className="text-body text-sm tabular-nums">
              {stage.deals.length}
            </span>
          </p>
          <div className="space-y-2">
            {stage.deals.map((deal) => (
              <div
                key={deal.company}
                className="bg-paper shadow-card rounded-[1.1rem] p-4"
              >
                <p className="font-semibold">{deal.company}</p>
                <p className="text-body mt-0.5 text-sm">{deal.next}</p>
                <span className="mt-3 flex items-center gap-2">
                  {deal.owner === "Agent" ? (
                    <Badge tone="cyan">YZ ajanı</Badge>
                  ) : (
                    <>
                      <Avatar
                        initials={deal.owner}
                        tone={deal.owner === "JO" ? "amber" : "violet"}
                        className="size-8"
                      />
                      <span className="text-body text-sm">Temsilcide</span>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
