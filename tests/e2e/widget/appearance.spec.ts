import { mkdir } from "node:fs/promises";

import type { Database } from "../../../db/database.types";
import { expectAccessible, localDatabase } from "../support";
import {
  expect,
  frame,
  hostPage,
  launcher,
  openWidget,
  siteA,
  test,
} from "./widget-support";

const evidence = "docs/evidence/widget-appearance";

type SiteUpdate = Database["public"]["Tables"]["sites"]["Update"];

async function setLook(values: SiteUpdate) {
  const { error } = await localDatabase()
    .from("sites")
    .update(values)
    .eq("id", siteA);
  expect(error).toBeNull();
}

const reset: SiteUpdate = {
  widget_position: "bottom-right",
  widget_subtitle: null,
  widget_starters: [],
  widget_launcher_label: null,
  widget_offset_x: 0,
  widget_offset_y: 0,
};

test.describe.serial("widget appearance on the customer's page", () => {
  test.afterAll(() => setLook(reset));

  for (const width of [375, 1440])
    test(`label, offsets, subtitle and starters at ${width}px`, async ({
      page,
      keys,
    }) => {
      await setLook({
        widget_position: "bottom-left",
        widget_subtitle: "Genelde birkaç saniyede yanıtlar",
        widget_starters: ["Kargo ne zaman gelir?", "İade nasıl yapılır?"],
        widget_launcher_label: "Sorunuz mu var?",
        widget_offset_x: 24,
        widget_offset_y: 40,
      });
      await page.setViewportSize({ width, height: 800 });
      await page.goto(hostPage("shop-a", { key: keys.a }));

      // The launcher carries its words and sits 16 + offset px from the corner.
      const button = launcher(page);
      await expect(button).toHaveText("Sorunuz mu var?");
      await expect(button).toHaveAttribute(
        "aria-label",
        /^Sorunuz mu var\? \(/,
      );
      const box = await button.boundingBox();
      expect(box?.x).toBeCloseTo(40, 0);
      expect(800 - (box?.y ?? 0) - (box?.height ?? 0)).toBeCloseTo(56, 0);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        ),
      ).toBe(false);
      await expectAccessible(page);
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: `${evidence}/launcher-${width}.png` });

      // Open: the subtitle under the title and the site's own starters.
      await openWidget(page);
      const chat = frame(page);
      await expect(chat.locator(".identity .tag").first()).toHaveText(
        "Genelde birkaç saniyede yanıtlar",
      );
      await expect(
        chat.getByRole("button", { name: "Kargo ne zaman gelir?" }),
      ).toBeVisible();
      await expect(
        chat.getByRole("button", { name: "İade nasıl yapılır?" }),
      ).toBeVisible();
      await expectAccessible(page);
      await page.screenshot({ path: `${evidence}/open-${width}.png` });
    });

  test("without a saved look it stays the round button in the corner", async ({
    page,
    keys,
  }) => {
    await setLook(reset);
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto(hostPage("shop-a", { key: keys.a }));
    const button = launcher(page);
    await expect(button).toBeVisible();
    await expect(button).toHaveText("");
    const box = await button.boundingBox();
    expect(box?.width).toBe(56);
    expect(1440 - (box?.x ?? 0) - (box?.width ?? 0)).toBeCloseTo(16, 0);
  });
});
