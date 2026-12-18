import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Presentation, PresentationFile } from "@oai/artifact-tool";

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const presentationDir = path.join(projectDir, "presentation");
const buildDir = path.join(presentationDir, ".build");
const assetDir = path.join(presentationDir, "assets");
const outputDir = path.join(
  projectDir,
  "outputs",
  "01a186ec-3084-7580-bd5f-2b6f7ee3948d",
);
const finalPath = path.join(outputDir, "Leaf_Bloom_Asia_3Minute_Thesis.pptx");
const candidatePath = path.join(buildDir, "leaf-bloom-candidate.pptx");
const previewPath = path.join(buildDir, "leaf-bloom-preview.png");
const receiptPath = path.join(buildDir, "leaf-bloom-validation.json");
const skillDir = path.join(
  "C:/Users/khaet/.codex/plugins/cache/openai-primary-runtime/presentations",
  "26.1201.11735/skills/presentations",
);
const runtimeNodeModules =
  "C:\\Program Files\\WindowsApps\\OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt\\dependencies\\node\\node_modules";
process.env.RUNTIME_NODE_MODULES = runtimeNodeModules;
process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES = runtimeNodeModules;
const helperPath = path.join(skillDir, "container_tools/artifact_tool_utils.mjs");
const {
  finalizePresentation,
  makeSpeakerNotesParagraphs,
} = await import(pathToFileURL(helperPath).href);

const fontFamily = "Georgia";
const colors = {
  paper: "#F8F3E8",
  paperLight: "#FFFCF6",
  ink: "#1C3A2D",
  inkMuted: "#53665A",
  forest: "#255E45",
  sage: "#DCE8D8",
  sageLine: "#C9D8C5",
  rose: "#D68796",
  rosePale: "#F2DDE1",
  marigold: "#E7A93F",
  marigoldPale: "#F8E8C7",
  white: "#FFFFFF",
};

await fs.mkdir(buildDir, { recursive: true });
await fs.mkdir(outputDir, { recursive: true });
const photoBytes = Object.fromEntries(
  await Promise.all(
    ["plant_304.jpeg", "plant_1419.jpeg", "plant_233.jpeg", "plant_933.jpg", "plant_132.jpeg"]
      .map(async (name) => [name, new Uint8Array(await fs.readFile(path.join(assetDir, name)))]),
  ),
);

const presentation = Presentation.create({
  slideSize: { width: 1280, height: 720 },
});
const slide = presentation.slides.add();
slide.background.fill = colors.paper;

function addText({
  name,
  text,
  left,
  top,
  width,
  height,
  fontSize,
  color = colors.ink,
  bold = false,
  italic = false,
  alignment = "left",
  verticalAlignment = "top",
  placeholderType,
}) {
  const shape = slide.shapes.add({
    name,
    geometry: "textbox",
    position: { left, top, width, height },
    fill: "none",
    line: { style: "solid", fill: "none", width: 0 },
    ...(placeholderType ? { placeholderType } : {}),
  });
  shape.text = text;
  shape.text.insets = 0;
  shape.text.style = {
    typeface: fontFamily,
    fontSize: `${fontSize}pt`,
    color,
    bold,
    italic,
    alignment,
    verticalAlignment,
    autoFit: "none",
    wrap: "square",
  };
  return shape;
}

function addRule(left, top, width, color = colors.sageLine, weight = 1) {
  return slide.shapes.add({
    name: "Divider",
    geometry: "line",
    position: { left, top, width, height: 1 },
    fill: "none",
    line: { style: "solid", fill: color, width: weight },
  });
}

function addPhotoFrame({ path: imagePath, left, top, size, alt, ring = 9 }) {
  slide.shapes.add({
    name: `Photo mat: ${alt}`,
    geometry: "ellipse",
    position: {
      left: left - ring,
      top: top - ring,
      width: size + ring * 2,
      height: size + ring * 2,
    },
    fill: colors.paperLight,
    line: { style: "solid", fill: colors.white, width: 1 },
    shadow: "shadow-md",
  });
  slide.images.add({
    blob: photoBytes[path.basename(imagePath)],
    contentType: "image/jpeg",
    alt,
    fit: "cover",
    geometry: "ellipse",
    position: { left, top, width: size, height: size },
  });
}

// Soft botanical atmosphere behind the photographic collage.
slide.shapes.add({
  name: "Rose atmospheric circle",
  geometry: "ellipse",
  position: { left: 1040, top: 0, width: 240, height: 240 },
  fill: colors.rosePale,
  line: { style: "solid", fill: "none", width: 0 },
});
slide.shapes.add({
  name: "Sage atmospheric circle",
  geometry: "ellipse",
  position: { left: 1110, top: 455, width: 170, height: 170 },
  fill: "#E5EDDF",
  line: { style: "solid", fill: "none", width: 0 },
});
slide.shapes.add({
  name: "Fine botanical orbit",
  geometry: "ellipse",
  position: { left: 754, top: 3, width: 492, height: 492 },
  fill: "none",
  line: { style: "solid", fill: colors.sageLine, width: 1 },
});

addText({
  name: "Document kicker",
  text: "3-MINUTE THESIS",
  left: 48,
  top: 30,
  width: 220,
  height: 18,
  fontSize: 9.5,
  color: colors.forest,
  bold: true,
});
addText({
  name: "Year",
  text: "2026",
  left: 596,
  top: 30,
  width: 170,
  height: 18,
  fontSize: 9.5,
  color: colors.inkMuted,
  bold: true,
  alignment: "right",
});
addText({
  name: "Title",
  text: "Leaf & Bloom Asia",
  left: 48,
  top: 54,
  width: 700,
  height: 60,
  fontSize: 42,
  color: colors.ink,
  bold: true,
  placeholderType: "title",
});
addText({
  name: "Subtitle",
  text: "A bilingual, visual field guide to 1,800 commonly observed plants",
  left: 48,
  top: 116,
  width: 700,
  height: 40,
  fontSize: 17,
  color: colors.inkMuted,
  placeholderType: "subtitle",
});

addText({
  name: "Question label",
  text: "THESIS QUESTION",
  left: 50,
  top: 160,
  width: 180,
  height: 16,
  fontSize: 8.5,
  color: colors.rose,
  bold: true,
});
slide.shapes.add({
  name: "Question callout",
  geometry: "roundRect",
  position: { left: 48, top: 180, width: 700, height: 58 },
  fill: colors.sage,
  line: { style: "solid", fill: "none", width: 0 },
  borderRadius: 14,
});
slide.shapes.add({
  name: "Question accent",
  geometry: "rect",
  position: { left: 48, top: 184, width: 4, height: 50 },
  fill: colors.rose,
  line: { style: "solid", fill: "none", width: 0 },
});
addText({
  name: "Research question",
  text:
    "How can commonness, bilingual naming, and visual evidence help non-specialists notice and discuss Asian plants?",
  left: 67,
  top: 192,
  width: 661,
  height: 38,
  fontSize: 16.5,
  color: colors.ink,
  italic: true,
});

addText({
  name: "Why heading",
  text: "WHY THIS TOPIC",
  left: 48,
  top: 255,
  width: 200,
  height: 18,
  fontSize: 9.5,
  color: colors.rose,
  bold: true,
});
addText({
  name: "Why body",
  text:
    "Plants are part of everyday life, yet recognition is split across English, Traditional Chinese, and Latin names. Pairing those names with photographs and observation evidence gives non-specialists a route into botany.",
  left: 48,
  top: 276,
  width: 700,
  height: 56,
  fontSize: 15,
  color: colors.ink,
});

addText({
  name: "Features heading",
  text: "WHAT THE WEBSITE DOES",
  left: 48,
  top: 347,
  width: 230,
  height: 18,
  fontSize: 9.5,
  color: colors.rose,
  bold: true,
});

const featureBlocks = [
  {
    label: "SEARCH",
    body: "English, Traditional Chinese, Latin, and aliases in one field.",
    left: 48,
    top: 370,
  },
  {
    label: "EXPLORE",
    body: "Asia map, regional trails, habitat, colour, and growth-form filters.",
    left: 402,
    top: 370,
  },
  {
    label: "COMPARE",
    body: "Photo galleries, lookalikes, seasonal activity, and name stories.",
    left: 48,
    top: 438,
  },
  {
    label: "LEARN & REVIEW",
    body: "Quiz, spaced review, narration, private journal, and QC desk.",
    left: 402,
    top: 438,
  },
];

for (const feature of featureBlocks) {
  addRule(feature.left, feature.top, 338, colors.sageLine, 1);
  addText({
    name: `Feature heading: ${feature.label}`,
    text: feature.label,
    left: feature.left,
    top: feature.top + 8,
    width: 338,
    height: 17,
    fontSize: 9,
    color: colors.forest,
    bold: true,
  });
  addText({
    name: `Feature body: ${feature.label}`,
    text: feature.body,
    left: feature.left,
    top: feature.top + 29,
    width: 328,
    height: 42,
    fontSize: 13.5,
    color: colors.ink,
  });
}

addRule(48, 505, 692, colors.sageLine, 1);
const metrics = [
  ["1,800", "species"],
  ["1,800", "photos"],
  ["1,442", "descriptions"],
  ["1,301", "regional records"],
];
for (const [index, [value, label]] of metrics.entries()) {
  const left = 48 + index * 174;
  addText({
    name: `Metric value: ${label}`,
    text: value,
    left,
    top: 517,
    width: 160,
    height: 30,
    fontSize: 21,
    color: colors.forest,
    bold: true,
  });
  addText({
    name: `Metric label: ${label}`,
    text: label,
    left,
    top: 545,
    width: 160,
    height: 17,
    fontSize: 8.5,
    color: colors.inkMuted,
  });
}

addText({
  name: "Evaluation next step",
  text:
    "Next step: test whether the guide improves recognition and confidence with first-time users.",
  left: 48,
  top: 571,
  width: 700,
  height: 24,
  fontSize: 11.5,
  color: colors.forest,
  italic: true,
});

slide.shapes.add({
  name: "Evidence note background",
  geometry: "roundRect",
  position: { left: 48, top: 602, width: 700, height: 31 },
  fill: colors.marigoldPale,
  line: { style: "solid", fill: "none", width: 0 },
  borderRadius: 9,
});
addText({
  name: "Evidence note",
  text:
    "Evidence note: “common” means frequently observed in iNaturalist, not ecological abundance. Data snapshot: 26 Nov 2026.",
  left: 59,
  top: 609,
  width: 678,
  height: 18,
  fontSize: 8.5,
  color: colors.ink,
});
addText({
  name: "Sources and photo credit",
  text:
    "Sources: iNaturalist (Asia research-grade observations, taxon photos, place checklists); Wikidata (labels and aliases); Wikipedia (summaries, CC BY-SA); Natural Earth (map geometry, public domain); OpenCC (Chinese-script normalization). Photos: iNaturalist contributors, CC0/CC BY.",
  left: 48,
  top: 641,
  width: 700,
  height: 42,
  fontSize: 8,
  color: colors.inkMuted,
});

const photoBase = path.join(assetDir, "plant_");
addPhotoFrame({
  path: `${photoBase}304.jpeg`,
  left: 895,
  top: 45,
  size: 268,
  alt: "Butterfly ginger lily, white flowers",
  ring: 10,
});
addPhotoFrame({
  path: `${photoBase}1419.jpeg`,
  left: 1100,
  top: 186,
  size: 140,
  alt: "Philippine ground orchid, purple flowers",
  ring: 8,
});
addPhotoFrame({
  path: `${photoBase}233.jpeg`,
  left: 814,
  top: 270,
  size: 176,
  alt: "Ostrich fern, green fronds",
  ring: 8,
});
addPhotoFrame({
  path: `${photoBase}933.jpg`,
  left: 954,
  top: 326,
  size: 152,
  alt: "Yellow water-lily, leaves and flower",
  ring: 8,
});
addPhotoFrame({
  path: `${photoBase}132.jpeg`,
  left: 1086,
  top: 351,
  size: 112,
  alt: "Cerulean flax-lily, small blue flowers",
  ring: 7,
});

addText({
  name: "Photo caption",
  text: "Butterfly ginger, ground orchid, ostrich fern, water-lily, and flax-lily",
  left: 808,
  top: 502,
  width: 420,
  height: 20,
  fontSize: 8.5,
  color: colors.inkMuted,
  italic: true,
});

slide.shapes.add({
  name: "Design choice card",
  geometry: "roundRect",
  position: { left: 808, top: 536, width: 420, height: 134 },
  fill: colors.forest,
  line: { style: "solid", fill: "none", width: 0 },
  borderRadius: 22,
  shadow: "shadow-lg",
});
addText({
  name: "Design choice heading",
  text: "The design choice",
  left: 833,
  top: 557,
  width: 260,
  height: 18,
  fontSize: 9,
  color: colors.marigoldPale,
  bold: true,
});
addText({
  name: "Design choice body",
  text:
    "Put the names, a photograph, and an observation clue in the same view, so a plant can move from unfamiliar to memorable.",
  left: 833,
  top: 582,
  width: 366,
  height: 62,
  fontSize: 13.5,
  color: colors.paperLight,
});

slide.speakerNotes.text = makeSpeakerNotesParagraphs({
  cues: [
    "0:00–0:30. Open with a familiar plant: many people recognize the flower before they know its English, Chinese, or scientific name.",
    "0:30–1:00. Explain the access problem. Everyday names are useful, but they are fragmented across languages and technical taxonomy.",
    "1:00–2:15. Tour the website: bilingual search, the Asia map and trails, photographs with identifying clues, lookalikes, seasonal observation activity, spaced review, and the private field journal.",
    "2:15–2:40. Point to the corpus metrics and the evidence note. Emphasize that the ranking measures observation frequency, not ecological abundance.",
    "2:40–3:00. Close with the next research step: measure whether the guide improves plant recognition and confidence with non-specialists.",
  ],
  sources: [
    "iNaturalist Asia species counts and taxon records: https://api.inaturalist.org/v1/observations/species_counts?place_id=97395&taxon_id=47126&quality_grade=research",
    "iNaturalist Asia place and checklist evidence: https://www.inaturalist.org/places/asia",
    "Wikidata labels, aliases, and identifiers: https://www.wikidata.org/",
    "Wikipedia summaries, licensed CC BY-SA: https://www.wikipedia.org/",
    "Natural Earth country geometry, public domain: https://www.naturalearthdata.com/",
    "Butterfly ginger lily photo: iNaturalist, CC0, https://www.inaturalist.org/taxa/143955",
    "Philippine ground orchid photo: Joey Santore, CC BY, https://www.inaturalist.org/taxa/132672",
    "Yellow water-lily photo: iNaturalist contributor Татьяна Прозорова, CC0, https://www.inaturalist.org/taxa/57850",
    "Ostrich fern photo: Tom Norton, CC BY, https://www.inaturalist.org/taxa/82574",
    "Cerulean flax-lily photo: iNaturalist, CC0, https://www.inaturalist.org/taxa/346164",
  ],
});
slide.speakerNotes.setVisible(true);

const preview = await presentation.export({
  slide,
  format: "png",
  scale: 1,
});
await fs.writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));

await (await PresentationFile.exportPptx(presentation)).save(candidatePath);

const requirements = {
  requestedSlideCount: 1,
  coverOmissionRequestQuote: "static one page ppt slide",
  layoutArgs: ["--cover-role", "none"],
  requiredNativeTableOwnerSlides: [],
  requiredNativeChartOwnerSlides: [],
};
const fontPolicy = {
  basis: "design",
  families: [fontFamily],
};

const result = await finalizePresentation({
  ...requirements,
  workspaceDir: projectDir,
  candidatePath,
  finalPath,
  pythonExecutable:
    "C:\\Program Files\\WindowsApps\\OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt\\dependencies\\python\\python.exe",
  integrityValidatorPath: path.join(
    skillDir,
    "container_tools/inspect_presentation_package_integrity.py",
  ),
  layoutValidatorPath: path.join(
    skillDir,
    "container_tools/inspect_presentation_layout_geometry.py",
  ),
  layoutArgs: [
    "--expected-slide-size-emu",
    "12192000,6858000",
    "--validate-bullet-geometry",
    "--cover-role",
    "none",
  ],
  requiredNativeTableOwnerSlides: [],
  requiredNativeChartOwnerSlides: [],
  fontPolicy,
  verifyArtifactToolImport: true,
  receiptPath,
});

console.log(
  JSON.stringify(
    {
      finalPath,
      previewPath,
      result,
    },
    null,
    2,
  ),
);
