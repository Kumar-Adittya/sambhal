import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseWhyChooseUs,
  serializeWhyChooseUs,
  whySectionEnabled,
} from "../why-choose-us";

describe("why-choose-us", () => {
  it("round-trips heading, intro and title/body pairs", () => {
    const raw = serializeWhyChooseUs({
      heading: "Why work with us",
      intro: "Local experts since 2012.",
      items: [
        { title: "Verified inventory", body: "Every listing is checked on site." },
        { title: "Fast follow-up", body: "" },
      ],
    });
    const parsed = parseWhyChooseUs(raw);
    assert.equal(parsed.heading, "Why work with us");
    assert.equal(parsed.intro, "Local experts since 2012.");
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items[0].title, "Verified inventory");
    assert.equal(parsed.items[0].body, "Every listing is checked on site.");
    assert.equal(parsed.items[1].title, "Fast follow-up");
  });

  it("treats legacy plain strings as titles", () => {
    const parsed = parseWhyChooseUs(["Trusted local advisor", "Transparent pricing"]);
    assert.equal(parsed.items[0].title, "Trusted local advisor");
    assert.equal(parsed.items[0].body, "");
  });

  it("respects section toggle", () => {
    assert.equal(whySectionEnabled(undefined), true);
    assert.equal(whySectionEnabled({ why: true }), true);
    assert.equal(whySectionEnabled({ why: false }), false);
  });
});
