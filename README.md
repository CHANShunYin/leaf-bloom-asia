# Leaf & Bloom Asia: A Bilingual English–Traditional Chinese Plant-Name Corpus Explorer

**葉間亞洲：英繁植物名稱雙語語料探索器**

A bilingual digital field guide and interactive corpus explorer covering plants commonly observed across Asia and nearby regions. The project combines a searchable photographic field guide with a reproducible 500-entry research sample examining how English and Traditional Chinese plant names correspond.

## Live website

- **Website:** https://chanshunyin.github.io/leaf-bloom-asia/
- **Corpus Lab:** https://chanshunyin.github.io/leaf-bloom-asia/corpus.html
- **Review Desk:** https://chanshunyin.github.io/leaf-bloom-asia/review.html
- **Learning Report:** https://chanshunyin.github.io/leaf-bloom-asia/report.html
- **Codebook:** https://chanshunyin.github.io/leaf-bloom-asia/codebook.html
- **AI Use Declaration:** https://chanshunyin.github.io/leaf-bloom-asia/ai-use.html
- **Credits & Acknowledgements:** https://chanshunyin.github.io/leaf-bloom-asia/credits.html

## Main features

- Searchable and filterable bilingual plant field guide
- 1,800 regional plant records and reusable credited photographs
- Interactive regional map, themed trails, quiz, journal and comparison tools
- Corpus explorer with search, category and verification filters
- Sortable data table, entry details and CSV export
- Three linked visualisations:
  - Term-Length Scatterplot
  - Naming-Strategy Treemap
  - Bilingual Name-Component Network
- Shareable search and filter state in the URL
- English / Traditional Chinese interface switch
- Review Desk and reusable photo-credit register

## Corpus

- Frozen frame: 1,800 plant records
- Sample: 500 entries
- Sampling seed: 2026
- Required fields: `source_text`, `target_text`, `source`, `category` and `human_checked`
- Manual review: 51 checked entries, with 9 reported errors
- Codebook: five categories, version 1.1
- Both reviewer-suggested name corrections are integrated into the processed CSV

The canonical corpus is available at:

`data/processed/corpus_500_en_zh_hant.csv`

## Repository structure

- `site/` — static website published to GitHub Pages
- `data/processed/` — processed corpus and metadata
- `*.py` — collection, validation and corpus-building scripts
- `presentation/` — presentation and test files
- `.github/workflows/deploy-pages.yml` — automatic GitHub Pages deployment

## Run locally

From the repository root:

```powershell
python -m http.server 8765 --directory site
```

Then open:

`http://127.0.0.1:8765/index.html`

## Sources and credits

- iNaturalist contributors: taxon names, observations, place checklists and photographs
- Wikidata: linked identifiers, labels and aliases
- Wikipedia/Wikimedia contributors: adapted descriptions under CC BY-SA
- Natural Earth: public-domain map geometry
- OpenCC: Chinese normalization tooling

Photographs without a verified reusable licence were removed. Individual photographer credits and licence codes are displayed with the retained images and listed in:

`site/data/photo-credits.csv`

See the [Credits page](https://chanshunyin.github.io/leaf-bloom-asia/credits.html) for the full reuse policy and acknowledgements.

## Project context

Course: Translation Technology in the Age of AI (2026R1)  
Department of Translation, The Chinese University of Hong Kong
