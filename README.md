# Google Timeline to Owntracks Converter

Conversion of Google Timeline JSON exports to Owntracks .rec format files organized by month.

## Quick Start

Download `Timeline.json` (Your Google Timeline export file from the Google Maps Android App) and run:

```bash
node main.js -i Timeline.json -o tracks_monthly -u yourname
```

## Usage

### Installation

```bash
npx google-timeline-to-owntracks -i timeline.json
```

### Features

- Processes Google Timeline `semanticSegments[].timelinePath[]`
- Converts "43.7817776°, 5.039375°" coordinate format to decimal
- Handles timezone offsets in timestamps
- Creates monthly .rec files (2013-08.rec, 2024-03.rec, etc.)
- Proper Owntracks format: `timestamp \t * \t json_record`

### Custom Input/Output

```bash
./working_converter.sh input_file.json output_directory
```

### What it does

1. **Extracts location points** from Google Timeline's `semanticSegments[].timelinePath[]`
2. **Converts coordinates** from Google's "43.7817776°, 5.039375°" format to decimal degrees
3. **Converts timestamps** from ISO format to Unix timestamps for Owntracks
4. **Creates monthly files** like `2013-08.rec`, `2024-03.rec`, etc.
5. **Formats as Owntracks .rec** with tab-separated: `timestamp \t * \t json_record`

## Output Format

Each .rec file contains lines like:

```plain
2013-08-10T11:26:00.000+02:00	*	{"_type":"location","_id":"52060728","lat":43.7817776,"lon":5.039375,...}
```

Fields in the JSON:

- `_type`: Always "location"
- `_id`: Generated hex ID 
- `lat`/`lon`: Decimal coordinates
- `tst`: Unix timestamp
- `topic`: "owntracks/fernando/phone" (customizable in script)
- Standard Owntracks metadata (acc, batt, etc.)

## Importing to Owntracks

Copy the generated .rec files to your Owntracks data directory
