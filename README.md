# Amazon Bestselling Books Analysis

Interactive analysis and report for a 500-row Amazon bestselling books dataset.

## Contents

- `Amazon_BestSelling_Books_500.csv` - source dataset used for the analysis.
- `dashboard.html` - interactive browser dashboard.
- `dashboard.css` - dashboard styling.
- `dashboard.js` - CSV parsing, analysis, filtering, and chart rendering.
- `Amazon_Bestsellers_2024_Trend_Report.docx` - report-style summary of the findings and market context.

## How to View the Dashboard

From this folder, run a simple local web server:

```bash
python -m http.server 8765
```

Then open:

```text
http://127.0.0.1:8765/dashboard.html
```

The dashboard includes filters for category, format, year range, metric, and text search.

## Key Findings

- 2024 has the highest number of books in the dataset, with 63 entries.
- Publication year and bestseller count have a positive association in this dataset.
- Older books tend to have more weeks on list and more reviews, which suggests durability and time-to-accumulate effects.
- Fiction and Non-Fiction are nearly balanced in the dataset.
- The 2024 spike is consistent with a mix of reading-demand momentum, social discovery, genre surges, and current-list recency.

## Interpretation Note

The analysis assumes the dataset is accurate. The dataset can show associations, but it cannot prove causality by itself. In particular, 2024 having the most entries could reflect higher reader demand, more effective marketing, social-media discovery, Amazon ranking dynamics, publishing volume, or some combination of these factors.
