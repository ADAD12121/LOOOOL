// ========================================
// SWIFT NOTIFIER BACKEND - ULTRA OPTIMIZED
// Handles 80+ bots with auto-cleanup & rate sorting
// 
// IMPORTANT: 10-second cleanup affects BACKEND only!
// GUI keeps logs until user manually clears them.
// This prevents server memory overflow while letting
// users keep their logs as long as they want.
// ========================================

const express = require('express');
const cors = require('cors');
const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// In-memory storage optimized for speed
let brainrotFindings = new Map(); // Using Map for O(1) lookups
const FINDING_EXPIRY_MS = 10 * 1000; // 10 seconds - BACKEND cleanup only (not GUI)

// Helper: Parse rate string to numeric value for sorting
function parseRateValue(rateValue) {
    if (typeof rateValue === 'number') return rateValue;
    if (typeof rateValue !== 'string') return 0;
    
    const cleanStr = rateValue.replace(/\s+/g, '').toLowerCase();
    const match = cleanStr.match(/([0-9]+\.?[0-9]*)/);
    if (!match) return 0;
    
    const num = parseFloat(match[1]);
    if (isNaN(num)) return 0;
    
    if (cleanStr.includes('b')) return num * 1000000000;
    if (cleanStr.includes('m')) return num * 1000000;
    if (cleanStr.includes('k')) return num * 1000;
    return num;
}

// Helper: Find highest rate pet in a finding
function getHighestRate(finding) {
    if (!finding.rates) return 0;
    
    let maxRate = 0;
    for (const pet in finding.rates) {
        const rate = parseRateValue(finding.rates[pet]);
        if (rate > maxRate) maxRate = rate;
    }
    return maxRate;
}

// 🔥 AGGRESSIVE CLEANUP - Every 2 seconds, delete findings older than 10 seconds
// NOTE: This only affects the BACKEND (Render server) - GUI keeps logs until user clicks Clear
setInterval(() => {
    const now = Date.now();
    const before = brainrotFindings.size;
    
    for (const [key, finding] of brainrotFindings.entries()) {
        if ((now - finding.timestamp) >= FINDING_EXPIRY_MS) {
            brainrotFindings.delete(key);
        }
    }
    
    const removed = before - brainrotFindings.size;
    if (removed > 0) {
        console.log(`🧹 Cleanup: Removed ${removed} old findings (${brainrotFindings.size} remaining)`);
    }
}, 2000); // Run every 2 seconds

// Health check endpoint
app.get('/', (req, res) => {
    res.json({
        status: 'online',
        service: 'Swift Notifier Backend - ULTRA OPTIMIZED',
        uptime: process.uptime(),
        totalFindings: brainrotFindings.size,
        expiryTime: '10 seconds',
        timestamp: Date.now()
    });
});

// 🔥 SUBMIT ENDPOINT - Optimized for 80 bots
app.post('/submit', (req, res) => {
    try {
        const { placeId, timestamp, brainrots } = req.body;

        // Validate
        if (!placeId || !timestamp || !brainrots || !Array.isArray(brainrots)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid format. Required: placeId, timestamp, brainrots[]'
            });
        }

        if (brainrots.length === 0) {
            return res.json({
                success: true,
                message: 'No brainrots to process',
                processed: 0
            });
        }

        const jobId = req.headers['x-job-id'] || req.headers['roblox-job-id'] || 'unknown';
        const serverTimestamp = Date.now();
        const findingKey = `${placeId}_${jobId}`;
        
        // 🔥 Find the HIGHEST RATE pet from this submission
        let highestPet = null;
        let highestRate = 0;
        let highestRateString = "Unknown";
        let highestPosition = null;
        
        brainrots.forEach(brainrot => {
            // Skip if rate is "Unknown" or invalid
            if (!brainrot.rate || brainrot.rate === "Unknown") {
                return;
            }
            
            const rateNumeric = parseRateValue(brainrot.rate);
            
            if (rateNumeric > highestRate) {
                highestRate = rateNumeric;
                highestPet = brainrot.name;
                highestRateString = brainrot.rate;
                highestPosition = brainrot.position || null;
            }
        });
        
        // Skip if no valid pet found (all were "Unknown" rates)
        if (!highestPet) {
            return res.json({
                success: true,
                message: 'No valid pets with rates found',
                processed: 0
            });
        }
        
        // Create finding with ONLY the highest rate pet
        const finding = {
            placeId: placeId,
            jobId: jobId,
            timestamp: serverTimestamp,
            pets: [highestPet],  // Only ONE pet
            rates: {
                [highestPet]: highestRateString
            },
            positions: highestPosition ? {
                [highestPet]: highestPosition
            } : {}
        };

        brainrotFindings.set(findingKey, finding);

        console.log(`✅ ${brainrotFindings.has(findingKey) ? 'Updated' : 'New'}: ${placeId}/${jobId} - ${highestPet} (${highestRateString})`);

        res.json({
            success: true,
            message: 'Processed successfully',
            processed: 1,  // Always 1 pet per server
            pet: highestPet,
            rate: highestRateString,
            totalFindings: brainrotFindings.size
        });

    } catch (error) {
        console.error('❌ Submit error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

// 🔥 API ENDPOINT - Returns findings sorted by HIGHEST RATE first
app.get('/api/pets', (req, res) => {
    try {
        // Convert Map to Array
        const findingsArray = Array.from(brainrotFindings.values());
        
        // 🔥 SORT BY HIGHEST RATE (descending)
        const sortedFindings = findingsArray.sort((a, b) => {
            return getHighestRate(b) - getHighestRate(a);
        });

        res.json({
            success: true,
            pets: sortedFindings,
            total: sortedFindings.length,
            timestamp: Date.now()
        });

    } catch (error) {
        console.error('❌ API error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

// 📊 STATS ENDPOINT
app.get('/stats', (req, res) => {
    try {
        let totalBrainrots = 0;
        const brainrotCounts = {};
        
        for (const finding of brainrotFindings.values()) {
            finding.pets.forEach(pet => {
                totalBrainrots++;
                brainrotCounts[pet] = (brainrotCounts[pet] || 0) + 1;
            });
        }

        const topBrainrots = Object.entries(brainrotCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([name, count]) => ({ name, count }));

        res.json({
            success: true,
            stats: {
                totalFindings: brainrotFindings.size,
                uniqueServers: brainrotFindings.size,
                totalBrainrots: totalBrainrots,
                topBrainrots: topBrainrots,
                uptime: process.uptime(),
                expiryTime: '10 seconds',
                timestamp: Date.now()
            }
        });

    } catch (error) {
        console.error('❌ Stats error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

// 🗑️ CLEAR ENDPOINT
app.post('/clear', (req, res) => {
    const previousCount = brainrotFindings.size;
    brainrotFindings.clear();
    
    console.log(`🗑️ Cleared ${previousCount} findings`);
    
    res.json({
        success: true,
        message: `Cleared ${previousCount} findings`,
        totalFindings: 0
    });
});

// 🔍 SEARCH ENDPOINT - Sorted by rate
app.get('/search/:brainrotName', (req, res) => {
    try {
        const brainrotName = req.params.brainrotName;
        const matches = [];
        
        for (const finding of brainrotFindings.values()) {
            if (finding.pets.includes(brainrotName)) {
                matches.push({
                    placeId: finding.placeId,
                    jobId: finding.jobId,
                    timestamp: finding.timestamp,
                    rate: finding.rates[brainrotName],
                    position: finding.positions[brainrotName]
                });
            }
        }
        
        // Sort by rate (highest first)
        matches.sort((a, b) => parseRateValue(b.rate) - parseRateValue(a.rate));

        res.json({
            success: true,
            brainrot: brainrotName,
            matches: matches,
            total: matches.length
        });

    } catch (error) {
        console.error('❌ Search error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log('');
    console.log('╔═══════════════════════════════════════╗');
    console.log('║   SWIFT NOTIFIER - ULTRA OPTIMIZED   ║');
    console.log('╚═══════════════════════════════════════╝');
    console.log('');
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`⚡ Auto-cleanup: Every 2 seconds`);
    console.log(`⏱️  Data expiry: 10 seconds (BACKEND ONLY)`);
    console.log(`📊 Rate sorting: HIGHEST first`);
    console.log('');
    console.log('📌 IMPORTANT:');
    console.log('   - Backend auto-deletes old findings after 10s');
    console.log('   - GUI keeps logs until user clicks Clear Log');
    console.log('   - This prevents server memory overflow');
    console.log('');
    console.log('📡 Endpoints:');
    console.log('   POST /submit - Bot submissions');
    console.log('   GET  /api/pets - Sorted findings');
    console.log('   GET  /stats - Statistics');
    console.log('   GET  /search/:name - Search pet');
    console.log('   POST /clear - Clear all');
    console.log('');
    console.log('✅ Ready for 80+ bots!');
    console.log('');
});
