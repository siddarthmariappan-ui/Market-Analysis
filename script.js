// Chart instances
let priceChartInstance = null;
let volatilityChartInstance = null;
let marketTrendChartInstance = null;
let riskPieChartInstance = null;

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    Chart.defaults.color = '#9CA3AF';
    Chart.defaults.font.family = "'Inter', sans-serif";
    
    document.getElementById('regenerateData').addEventListener('click', generateDashboard);
    
    // Initialize Navigation
    initNavigation();
    
    // Initial generation
    generateDashboard();
});

function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Remove active class from all nav items
            navItems.forEach(nav => nav.classList.remove('active'));
            
            // Add active class to clicked item
            e.currentTarget.classList.add('active');
            
            // Hide all view sections
            document.querySelectorAll('.view-section').forEach(section => {
                section.classList.remove('active');
                section.style.display = 'none';
            });
            
            // Show target view section
            const targetId = e.currentTarget.getAttribute('data-target');
            if (targetId) {
                const targetView = document.getElementById(targetId);
                targetView.style.display = 'block';
                // Slight delay for animation to kick in properly
                setTimeout(() => {
                    targetView.classList.add('active');
                    if (targetId === 'market-trends-view' && marketTrendChartInstance) {
                        marketTrendChartInstance.resize();
                    }
                    if (targetId === 'risk-analysis-view' && riskPieChartInstance) {
                        riskPieChartInstance.resize();
                    }
                }, 10);
            }
        });
    });
}

function generateDashboard() {
    // January to April has 120 days. May has 31 days. Total 151 days.
    const janToAprDays = 120;
    const mayDays = 31;
    
    // Starting Gold Price per 10g in INR ~ Date: Jan 1st
    const startPrice = 64000;
    
    // Simulate Jan-Apr Actual (Upward trend + moderate volatility)
    const histData = generateMarketData(janToAprDays, startPrice, 0.001, 0.01, new Date('2026-01-01'));
    
    // Predict May (Slightly increased volatility based on April)
    const lastPrice = histData.prices[histData.prices.length - 1];
    const lastDate = new Date(histData.dates[histData.dates.length - 1]);
    const predData = generateMarketData(mayDays, lastPrice, 0.0005, 0.015, lastDate, false);
    
    // Combine for plotting
    const allPrices = histData.prices.concat(predData.prices);
    const allDates = histData.dates.concat(predData.dates);
    const allReturns = histData.returns.concat(predData.returns);
    
    const volatility = calculateRollingVolatility(allReturns, 15); // 15-day rolling
    const alignedVol = new Array(14).fill(null).concat(volatility);
    
    updateKPIs(histData.prices, predData.prices, alignedVol);
    renderPriceChart(allDates, allPrices, janToAprDays);
    renderVolatilityChart(allDates, alignedVol, janToAprDays);
    
    // Render new charts
    renderMarketTrendChart(histData.dates, histData.prices);
    renderRiskPieChart(volatility[volatility.length - 1]);
}

// Geometric Brownian Motion Data Generator
function generateMarketData(days, startPrice, mu, sigma, startDateObj, includeStart = true) {
    const dates = [];
    const prices = [];
    const returns = [];
    
    if (includeStart) {
        prices.push(startPrice);
        dates.push(startDateObj.toISOString().split('T')[0]);
    } else {
        // adjust starting offset
        days += 1;
    }
    
    let currentDate = new Date(startDateObj);
    let currentPrice = startPrice;
    
    for (let i = 1; i < days; i++) {
        // Generate Standard Normal
        let u1 = Math.random();
        let u2 = Math.random();
        let z0 = Math.sqrt(-2.0 * Math.log(Math.max(u1, 0.00001))) * Math.cos(2.0 * Math.PI * u2);
        
        let dailyReturn = mu + sigma * z0;
        returns.push(dailyReturn);
        
        currentPrice = currentPrice * Math.exp(dailyReturn);
        prices.push(currentPrice);
        
        currentDate.setDate(currentDate.getDate() + 1);
        dates.push(currentDate.toISOString().split('T')[0]);
    }
    
    return { dates, prices, returns };
}

// Volatility Calculation (Standard Deviation)
function calculateRollingVolatility(returns, window) {
    const vol = [];
    for (let i = window - 1; i < returns.length; i++) {
        const slice = returns.slice(i - window + 1, i + 1);
        const mean = slice.reduce((a, b) => a + b) / window;
        const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / window;
        // Annualize
        vol.push(Math.sqrt(variance) * Math.sqrt(252));
    }
    return vol;
}

function updateKPIs(histPrices, predPrices, volatility) {
    const finalPredPrice = predPrices[predPrices.length - 1];
    const finalHistPrice = histPrices[histPrices.length - 1];
    
    const priceDiff = finalPredPrice - finalHistPrice;
    const percentChange = (priceDiff / finalHistPrice) * 100;
    
    document.getElementById('currentPrice').innerText = '₹' + finalPredPrice.toLocaleString('en-IN', {maximumFractionDigits: 2});
    
    const changeEl = document.getElementById('priceChange');
    changeEl.innerText = `${priceDiff >= 0 ? '+' : ''}₹${Math.abs(priceDiff).toLocaleString('en-IN', {maximumFractionDigits: 2})} by May 31 (${percentChange.toFixed(2)}%)`;
    changeEl.className = 'kpi-change ' + (priceDiff >= 0 ? 'color-green' : 'color-red');
    
    const currentVol = volatility[volatility.length - 1];
    document.getElementById('currentVolatility').innerText = (currentVol * 100).toFixed(2) + '%';
    
    // Analyst logic constraints
    const isPriceIncreasing = priceDiff > 0;
    const isVolatile = currentVol >= 0.15;
    const statusEl = document.getElementById('marketStatus');
    const adviceTitleEl = document.getElementById('adviceTitle');
    const adviceTextEl = document.getElementById('adviceText');

    if (currentVol > 0.25) {
        statusEl.innerText = "Highly Volatile";
        statusEl.className = "kpi-value status-text color-red";
        adviceTitleEl.innerText = "Hold Off (High Risk)";
        adviceTextEl.innerText = `With an annualized variance factor of ${(currentVol * 100).toFixed(1)}%, the gold market is experiencing chaotic swings. Even though the price may be ${isPriceIncreasing ? 'climbing' : 'dropping'} towards ₹${finalPredPrice.toLocaleString('en-IN', {maximumFractionDigits: 0})}, it is not a recommended time to buy gold right now. Wait for the market fluctuations to stabilize before making large investments.`;
    } else if (currentVol < 0.12) {
        statusEl.innerText = "Stable Growth";
        statusEl.className = "kpi-value status-text color-green";
        adviceTitleEl.innerText = isPriceIncreasing ? "Good Time To Buy" : "Wait For The Dip";
        adviceTextEl.innerText = isPriceIncreasing 
            ? `Our analysis indicates low volatility and a steady upward trend projecting towards ₹${finalPredPrice.toLocaleString('en-IN', {maximumFractionDigits: 0})}. Due to gold's current structural stability, this is largely considered a safe and favorable window to invest and afford gold assets before prices climb higher in May.`
            : `The market is highly stable, but gold prices are currently tracing a slow downward slope towards ₹${finalPredPrice.toLocaleString('en-IN', {maximumFractionDigits: 0})}. You can safely afford gold now, however waiting a bit longer may secure you a better price point later this month.`;
    } else {
        statusEl.innerText = "Normal Fluctuations";
        statusEl.className = "kpi-value status-text color-yellow";
        adviceTitleEl.innerText = "Moderate (Average Conditions)";
        adviceTextEl.innerText = `The May forecast indicates standard market conditions. Prices are expected to trend ${isPriceIncreasing ? 'up' : 'down'} towards ₹${finalPredPrice.toLocaleString('en-IN', {maximumFractionDigits: 0})}. It is reasonably safe to buy gold based on standard affordability, but do keep an eye on breaking financial news that may skew the trendlines.`;
    }
}

// Charts
function renderPriceChart(labels, data, splitIndex) {
    const ctx = document.getElementById('priceChart').getContext('2d');
    
    if (priceChartInstance) {
        priceChartInstance.destroy();
    }
    
    // Split into Historical and Predicted for coloring
    const histData = data.map((val, idx) => idx < splitIndex ? val : null);
    
    // Prediction data overlaps by 1 point to connect the line
    const predData = data.map((val, idx) => idx >= splitIndex - 1 ? val : null);
    
    let gradientHist = ctx.createLinearGradient(0, 0, 0, 400);
    gradientHist.addColorStop(0, 'rgba(59, 130, 246, 0.5)'); // Blue
    gradientHist.addColorStop(1, 'rgba(59, 130, 246, 0.0)');
    
    let gradientPred = ctx.createLinearGradient(0, 0, 0, 400);
    gradientPred.addColorStop(0, 'rgba(16, 185, 129, 0.5)'); // Green
    gradientPred.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
    
    priceChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Historical (Jan-Apr)',
                    data: histData,
                    borderColor: '#3B82F6',
                    backgroundColor: gradientHist,
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    fill: true,
                    tension: 0.1
                },
                {
                    label: 'Prediction (May)',
                    data: predData,
                    borderColor: '#10B981',
                    backgroundColor: gradientPred,
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    fill: true,
                    tension: 0.1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', align: 'end' },
                tooltip: { mode: 'index', intersect: false }
            },
            scales: {
                x: { grid: { color: 'rgba(255, 255, 255, 0.05)' } },
                y: { grid: { color: 'rgba(255, 255, 255, 0.05)' } }
            },
            interaction: { mode: 'nearest', axis: 'x', intersect: false }
        }
    });
}

function renderVolatilityChart(labels, data, splitIndex) {
    const ctx = document.getElementById('volatilityChart').getContext('2d');
    
    if (volatilityChartInstance) {
        volatilityChartInstance.destroy();
    }
    
    const histData = data.map((val, idx) => idx < splitIndex ? (val ? val * 100 : null) : null);
    const predData = data.map((val, idx) => idx >= splitIndex - 1 ? (val ? val * 100 : null) : null);
    
    volatilityChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Actual Volatility',
                    data: histData,
                    borderColor: '#F59E0B',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    fill: false,
                    tension: 0.4
                },
                {
                    label: 'Predicted Volatility',
                    data: predData,
                    borderColor: '#EF4444',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    fill: false,
                    tension: 0.4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', align: 'end' },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.parsed.y.toFixed(2) + '%';
                        }
                    }
                }
            },
            scales: {
                x: { grid: { color: 'rgba(255, 255, 255, 0.05)' } },
                y: { grid: { color: 'rgba(255, 255, 255, 0.05)' } }
            }
        }
    });
}

function renderMarketTrendChart(dates, prices) {
    const ctx = document.getElementById('marketTrendChart').getContext('2d');
    
    if (marketTrendChartInstance) {
        marketTrendChartInstance.destroy();
    }
    
    // Just show the last 30 days of actual data to see recent up/down movement clearly
    const recentDays = 30;
    const recentDates = dates.slice(-recentDays);
    const recentPrices = prices.slice(-recentDays);
    
    // Determine overall trend color
    const startPrice = recentPrices[0];
    const endPrice = recentPrices[recentPrices.length - 1];
    const isUpward = endPrice >= startPrice;
    
    let gradient = ctx.createLinearGradient(0, 0, 0, 400);
    if (isUpward) {
        gradient.addColorStop(0, 'rgba(16, 185, 129, 0.4)'); // Green
        gradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
    } else {
        gradient.addColorStop(0, 'rgba(239, 68, 68, 0.4)'); // Red
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0.0)');
    }
    
    marketTrendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: recentDates,
            datasets: [{
                label: 'Market Value (Last 30 Days)',
                data: recentPrices,
                borderColor: isUpward ? '#10B981' : '#EF4444',
                backgroundColor: gradient,
                borderWidth: 2,
                pointRadius: 3,
                pointBackgroundColor: isUpward ? '#10B981' : '#EF4444',
                fill: true,
                tension: 0.2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { mode: 'index', intersect: false }
            },
            scales: {
                x: { grid: { display: false } },
                y: { grid: { color: 'rgba(255, 255, 255, 0.05)' } }
            }
        }
    });
}

function renderRiskPieChart(currentVolatility) {
    const ctx = document.getElementById('riskPieChart').getContext('2d');
    
    if (riskPieChartInstance) {
        riskPieChartInstance.destroy();
    }
    
    // Base risk calculation on volatility. High volatility (> 0.25) means high risk.
    // Let's cap volatility mapping at 0.30 for 90% risk.
    let riskPercentage = (currentVolatility / 0.30) * 90;
    
    // Ensure bounds
    if (riskPercentage > 95) riskPercentage = 95;
    if (riskPercentage < 5) riskPercentage = 5;
    
    const possibilityPercentage = 100 - riskPercentage;
    
    riskPieChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Risk Amount', 'Investment Possibility/Safety'],
            datasets: [{
                data: [riskPercentage, possibilityPercentage],
                backgroundColor: [
                    '#EF4444', // Red for Risk
                    '#10B981'  // Green for Possibility
                ],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: { position: 'bottom', labels: { padding: 20, color: '#9CA3AF' } },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ' + context.parsed.toFixed(1) + '%';
                        }
                    }
                }
            }
        }
    });
}
