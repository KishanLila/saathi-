import type { ChatRequest, ProviderTurn } from "./types";

const GUIDES: Record<string, { title: string; steps: { title: string; instruction: string; tip?: string; warning?: string; check?: string; link?: { label: string; url: string } }[] }> = {
  chai: {
    title: "How to make chai",
    steps: [
      { title: "Boil water and milk", instruction: "Pour 1 cup water and 1 cup milk into a pan and bring it to a gentle boil.", tip: "Use full-cream milk for a richer cup." },
      { title: "Add tea and spices", instruction: "Add 2 teaspoons tea leaves, crushed ginger, and 2 cardamom pods.", warning: "Keep the flame medium so the milk does not boil over." },
      { title: "Sweeten", instruction: "Add sugar to taste and simmer for 2 minutes." },
      { title: "Strain and serve", instruction: "Turn off the heat, strain the chai into cups, and serve hot.", check: "Is the chai a warm brown colour and fragrant?" },
    ],
  },
  aadhaar: {
    title: "How to link Aadhaar with PAN",
    steps: [
      { title: "Open the official Income Tax portal", instruction: "Go to the official Income Tax e-filing site. Do not use a search ad or a look-alike page.", warning: "Use only incometax.gov.in. Saathi will never ask for your OTP.", link: { label: "Open incometax.gov.in", url: "https://www.incometax.gov.in/iec/foportal/" } },
      { title: "Choose Link Aadhaar", instruction: "On the home page, open Quick Links and choose Link Aadhaar." },
      { title: "Enter PAN and Aadhaar", instruction: "Type your PAN and Aadhaar number, then check the name shown.", check: "Does the name match both cards?" },
      { title: "Validate with OTP", instruction: "Enter the OTP sent to the mobile number linked with Aadhaar. You type the OTP yourself." },
      { title: "Confirm the status", instruction: "Open Link Aadhaar Status and confirm that PAN is linked.", tip: "If linking fails, the site shows the reason. Read that message before trying again." },
    ],
  },
  phone: {
    title: "Fix the Saathi floating helper",
    steps: [
      { title: "Allow display over other apps", instruction: "Open overlay settings and turn on Display over other apps for Saathi.", link: { label: "Open overlay settings", url: "#/fix/overlay" }, warning: "The bubble cannot appear outside the app until this is allowed." },
      { title: "Allow notifications", instruction: "Allow notifications so the helper can stay alive.", link: { label: "Open notification settings", url: "#/fix/notifications" } },
      { title: "Start the helper", instruction: "Open Phone overlay and tap Start overlay helpers. Then leave the app.", link: { label: "Open overlay setup", url: "#/overlay-setup" }, check: "Do you see a small bubble on the home screen?" },
      { title: "Drag and chat", instruction: "Drag the bubble to move it. Tap it to open chat and type a message.", tip: "Drop the bubble on the × at the bottom to hide it." },
    ],
  },
};

function pickGuide(last: string) {
  if (/chai|tea|चाय|ચા/i.test(last)) return GUIDES.chai;
  if (/aadhaar|aadhar|pan/i.test(last)) return GUIDES.aadhaar;
  if (/overlay|floating|saathi|permission|phone|keyboard/i.test(last)) return GUIDES.phone;
  return {
    title: "Step-by-step guide",
    steps: [
      { title: "Say the goal", instruction: `You asked: ${last || "for help"}. Start by naming the exact result you want.` },
      { title: "Do the first action", instruction: "Complete the first safe action, then check the result before moving on." },
      { title: "Finish and confirm", instruction: "Do the last action and confirm the result looks right.", check: "Did you get the result you wanted?" },
    ],
  };
}

export async function demoChat(req: ChatRequest): Promise<ProviderTurn> {
  const last = [...req.messages].reverse().find((m) => m.role === "user")?.content || "";
  if (req.tools.some((t) => t.name === "weather_now") && /weather|mausam|temperature/i.test(last)) {
    return { text: "", toolCalls: [{ id: "demo1", name: "weather_now", args: { place: "Delhi" } }] };
  }
  if (req.tools.some((t) => t.name === "web_search") && /search|news|who won/i.test(last)) {
    return { text: "", toolCalls: [{ id: "demo2", name: "web_search", args: { query: last } }] };
  }
  const wantsGuide = /step-by-step guide|make_guide|how to|how do|fix |link aadhaar|make chai|i'?m stuck/i.test(`${req.system}\n${last}`) && !/Answer simply/i.test(req.system);
  if (wantsGuide) {
    const guide = /i'?m stuck/i.test(last)
      ? {
          title: "Adapted steps",
          steps: [
            { title: "Look at the home page again", instruction: "On incometax.gov.in, scroll to Quick Links. Link Aadhaar is there, not inside Login.", tip: "If you only see a search ad, close it and open the official site again." },
            { title: "Open Link Aadhaar", instruction: "Tap Link Aadhaar, then enter PAN and Aadhaar yourself." },
            { title: "Check the name", instruction: "Confirm the name matches both cards before you continue.", check: "Can you see Link Aadhaar under Quick Links now?" },
          ],
        }
      : pickGuide(last);
    const reply = JSON.stringify({ guide });
    if (req.stream && req.handlers) req.handlers.onText(reply);
    return { text: reply, toolCalls: [] };
  }
  const reply = [
    "Demo mode is on, so this reply is local and does not call a paid API.",
    "",
    "You asked:",
    last || "(empty)",
    "",
    "To talk to a real model, open Settings and paste a Gemini or Groq key, or download a local model.",
    "You can also @mention Raja, Gaju, Mira, Pando, or Ullu.",
  ].join("\n");
  if (req.stream && req.handlers) {
    for (const word of reply.split(/(\s+)/)) {
      req.handlers.onText(word);
      await new Promise((r) => setTimeout(r, 12));
    }
  }
  return { text: reply, toolCalls: [] };
}
