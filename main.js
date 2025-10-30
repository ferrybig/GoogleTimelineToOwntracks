#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';

/**
 * Google Timeline to Owntracks Converter (Node.js)
 * Fast JavaScript implementation for better performance
 */
class TimelineConverter {
    constructor(options = {}) {
        this.inputFile = options.input || 'Timeline.json';
        this.outputDir = options.output || 'owntracks';
        this.username = options.username || process.env.USER || 'user';
        this.device = options.device || 'phone';
        this.processedCount = 0;
        this.writtenCount = 0;
        this.fileHandles = new Map();
    }

    log(message) {
        console.log(`[${new Date().toISOString()}] ${message}`);
    }

    // Generate a unique ID for each record
    generateId(timestamp, lat, lon) {
        const hash = createHash('md5')
            .update(`${timestamp}-${lat}-${lon}`)
            .digest('hex');
        return hash.substring(0, 8);
    }

    // Parse Google's coordinate format: "43.7817776°, 5.039375°"
    parseCoordinates(pointStr) {
        if (!pointStr || typeof pointStr !== 'string') return null;

        const coords = pointStr
            .replace(/°/g, '')
            .split(',')
            .map(c => parseFloat(c.trim()));

        if (coords.length !== 2 || isNaN(coords[0]) || isNaN(coords[1])) {
            return null;
        }

        const [lat, lon] = coords;

        // Validate coordinate ranges
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            return null;
        }

        return { lat, lon };
    }

    // Convert ISO timestamp to Unix timestamp
    parseTimestamp(isoString) {
        try {
            const date = new Date(isoString);
            if (isNaN(date.getTime())) return null;

            return {
                unix: Math.floor(date.getTime() / 1000),
                iso: isoString,
                month: date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
            };
        } catch (error) {
            return null;
        }
    }

    // Create Owntracks location record
    createOwntracksRecord(coords, timestamp, recordId) {
        return {
            _type: "location",
            _id: recordId,
            lat: coords.lat,
            lon: coords.lon,
            tst: timestamp.unix,
            created_at: timestamp.unix,
            topic: `owntracks/${this.username}/${this.device}`,
            tid: "js",
            acc: 10,
            alt: 0,
            batt: 100,
            bs: 1,
            cog: 0,
            conn: "m",
            m: 1,
            vac: 1,
            vel: 0,
            _http: true
        };
    }

    // Get or create file handle for a month
    getFileHandle(month) {
        if (!this.fileHandles.has(month)) {
            const filename = path.join(this.outputDir, `${month}.rec`);
            const handle = fs.createWriteStream(filename, { flags: 'a' });
            this.fileHandles.set(month, handle);
        }
        return this.fileHandles.get(month);
    }

    // Write record to monthly file
    writeRecord(timestamp, record) {
        const fileHandle = this.getFileHandle(timestamp.month);
        const line = `${timestamp.iso}\t*\t${JSON.stringify(record)}\n`;
        fileHandle.write(line);
        this.writtenCount++;
    }

    // Process a single timeline path point
    processTimelinePoint(point) {
        this.processedCount++;

        if (!point.time || !point.point) return false;

        const coords = this.parseCoordinates(point.point);
        if (!coords) return false;

        const timestamp = this.parseTimestamp(point.time);
        if (!timestamp) return false;

        const recordId = this.generateId(point.time, coords.lat, coords.lon);
        const record = this.createOwntracksRecord(coords, timestamp, recordId);

        this.writeRecord(timestamp, record);

        return true;
    }

    // Process timeline data using streaming approach
    async processTimeline() {
        this.log(`Reading timeline data from: ${this.inputFile}`);

        // Read and parse JSON
        const data = JSON.parse(fs.readFileSync(this.inputFile, 'utf8'));

        if (!data.semanticSegments || !Array.isArray(data.semanticSegments)) {
            throw new Error('Invalid timeline format: missing semanticSegments array');
        }

        this.log(`Found ${data.semanticSegments.length} semantic segments`);

        // Process each semantic segment
        for (let i = 0; i < data.semanticSegments.length; i++) {
            const segment = data.semanticSegments[i];

            if (segment.timelinePath && Array.isArray(segment.timelinePath)) {
                for (const point of segment.timelinePath) {
                    this.processTimelinePoint(point);
                }
            }

            // Progress reporting
            if ((i + 1) % 1000 === 0) {
                this.log(`Processed ${i + 1}/${data.semanticSegments.length} segments, ${this.processedCount} points, written ${this.writtenCount} records`);
            }
        }

        this.log(`Completed processing: ${this.processedCount} points processed, ${this.writtenCount} records written`);
    }

    // Close all file handles and wait for them to finish
    async closeFiles() {
        const promises = [];
        for (const handle of this.fileHandles.values()) {
            promises.push(new Promise((resolve) => {
                handle.end(resolve);
            }));
        }
        await Promise.all(promises);
        this.fileHandles.clear();
    }

    // Sort monthly files by timestamp
    async sortFiles() {
        this.log('Sorting monthly files...');

        const files = fs.readdirSync(this.outputDir)
            .filter(f => f.endsWith('.rec'))
            .map(f => path.join(this.outputDir, f));

        for (const file of files) {
            const content = fs.readFileSync(file, 'utf8').trim();
            if (!content) continue;

            const lines = content
                .split('\n')
                .filter(line => line.trim())
                .sort((a, b) => {
                    // Sort by timestamp (first field)
                    const timeA = a.split('\t')[0];
                    const timeB = b.split('\t')[0];
                    return timeA.localeCompare(timeB);
                });

            fs.writeFileSync(file, lines.join('\n') + '\n');
        }
    }

    // Generate statistics
    generateStats() {
        this.log('Generating statistics...');

        const files = fs.readdirSync(this.outputDir)
            .filter(f => f.endsWith('.rec'))
            .sort();

        let totalRecords = 0;
        const stats = [];

        for (const filename of files) {
            const filepath = path.join(this.outputDir, filename);
            const content = fs.readFileSync(filepath, 'utf8');
            const lines = content.split('\n').filter(line => line.trim());
            const count = lines.length;

            if (count > 0) {
                const firstLine = lines[0];
                const lastLine = lines[lines.length - 1];
                const firstDate = firstLine.split('\t')[0].split('T')[0];
                const lastDate = lastLine.split('\t')[0].split('T')[0];

                stats.push({
                    filename,
                    count,
                    dateRange: `${firstDate} to ${lastDate}`
                });
            } else {
                stats.push({
                    filename,
                    count: 0,
                    dateRange: 'empty'
                });
            }

            totalRecords += count;
        }

        // Display statistics
        console.log('\n=== Conversion Statistics ===');
        console.log(`Output directory: ${this.outputDir}`);
        console.log('\nMonthly breakdown:');

        for (const stat of stats) {
            console.log(`  ${stat.filename}: ${stat.count} records (${stat.dateRange})`);
        }

        console.log(`\nSummary:`);
        console.log(`  Total files: ${files.length}`);
        console.log(`  Total records: ${totalRecords}`);
        console.log(`  Average per file: ${Math.round(totalRecords / files.length)}`);

        return { totalFiles: files.length, totalRecords };
    }

    // Main conversion process
    async convert() {
        const startTime = Date.now();

        try {
            // Create output directory
            if (!fs.existsSync(this.outputDir)) {
                fs.mkdirSync(this.outputDir, { recursive: true });
            }

            this.log(`Starting conversion...`);
            this.log(`Input: ${this.inputFile}`);
            this.log(`Output: ${this.outputDir}`);

            // Process timeline
            await this.processTimeline();

            // Close file handles
            await this.closeFiles();

            // Sort files
            await this.sortFiles();

            // Generate statistics
            const stats = this.generateStats();

            const duration = ((Date.now() - startTime) / 1000).toFixed(2);
            this.log(`\n✅ Conversion completed in ${duration} seconds`);
            this.log(`📁 Files saved in: ${this.outputDir}/`);
            this.log(`🎯 Ready for import into Owntracks!`);

            return stats;

        } catch (error) {
            this.log(`❌ Error during conversion: ${error.message}`);
            throw error;
        }
    }
}

// CLI interface
export function main() {
    const args = process.argv.slice(2);

    // Parse arguments
    const options = {};

    for (let i = 0; i < args.length; i++) {
        switch (args[i]) {
            case '-i':
            case '--input':
                options.input = args[++i];
                break;
            case '-o':
            case '--output':
                options.output = args[++i];
                break;
            case '-u':
            case '--user':
                options.username = args[++i];
                break;
            case '-d':
            case '--device':
                options.device = args[++i];
                break;
            case '-h':
            case '--help':
                console.log(`
Google Timeline to Owntracks Converter (Node.js)

Usage: node main.js [options]

Options:
  -i, --input FILE     Input JSON file (default: Timeline.json)
  -o, --output DIR     Output directory (default: owntracks)
  -u, --user USER      Username for topic (default: ${process.env.USER || 'user'})
  -d, --device DEVICE  Device name for topic (default: phone)
  -h, --help           Show this help

Examples:
  node main.js
  node main.js -i timeline.json -o output
  node main.js -u john -d tablet
`);
                return;
            default:
                if (!options.input && !args[i].startsWith('-')) {
                    options.input = args[i];
                } else if (!options.output && !args[i].startsWith('-')) {
                    options.output = args[i];
                }
        }
    }

    // Run converter
    const converter = new TimelineConverter(options);
    converter.convert().catch(error => {
        console.error(`Fatal error: ${error.message}`);
        process.exit(1);
    });
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
    main();
}

export default TimelineConverter;