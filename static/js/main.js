// ==========================================================================
// BigQuery Release Notes - Main Javascript Logic
// ==========================================================================

// Global state variables
let allEntries = [];
let currentFilter = 'all';
let currentSearch = '';

// DOM Elements
const feedLoader = document.getElementById('feed-loader');
const feedError = document.getElementById('feed-error');
const feedEmpty = document.getElementById('feed-empty');
const feedTimeline = document.getElementById('feed-timeline');
const errorMessage = document.getElementById('error-message');
const retryButton = document.getElementById('retry-button');
const refreshButton = document.getElementById('refresh-button');
const refreshIcon = document.getElementById('refresh-icon');
const searchInput = document.getElementById('search-input');
const filterPills = document.getElementById('filter-pills');
const cacheStatusText = document.getElementById('cache-status-text');
const cacheDot = document.getElementById('cache-dot');
const clearSearchBtn = document.getElementById('clear-search-button');

// Drawer elements
const drawerOverlay = document.getElementById('details-drawer-overlay');
const drawerCloseBtn = document.getElementById('drawer-close-btn');

// ==========================================================================
// Initialization & Data Fetching
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes(false);
    setupEventListeners();
});

function setupEventListeners() {
    // Refresh button
    refreshButton.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Retry button on error
    retryButton.addEventListener('click', () => {
        fetchReleaseNotes(false);
    });

    // Search query listener
    searchInput.addEventListener('input', (e) => {
        currentSearch = e.target.value;
        filterAndRender();
    });

    // Filter pills listener
    filterPills.addEventListener('click', (e) => {
        const button = e.target.closest('.pill');
        if (!button) return;

        // Set active class
        Array.from(filterPills.children).forEach(pill => pill.classList.remove('active'));
        button.classList.add('active');

        // Apply filter
        currentFilter = button.dataset.filter;
        filterAndRender();
    });

    // Clear search & filter button
    clearSearchBtn.addEventListener('click', resetFilters);

    // Drawer close events
    drawerCloseBtn.addEventListener('click', closeDrawer);
    drawerOverlay.addEventListener('click', (e) => {
        if (e.target === drawerOverlay) {
            closeDrawer();
        }
    });

    // Keyboard ESC to close drawer
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !drawerOverlay.classList.contains('hidden')) {
            closeDrawer();
        }
    });
}

function resetFilters() {
    searchInput.value = '';
    currentSearch = '';
    currentFilter = 'all';

    Array.from(filterPills.children).forEach(pill => {
        if (pill.dataset.filter === 'all') {
            pill.classList.add('active');
        } else {
            pill.classList.remove('active');
        }
    });

    filterAndRender();
}

/**
 * Fetches data from the local API endpoint
 * @param {boolean} forceRefresh - If true, tells the server to bypass its cache
 */
async function fetchReleaseNotes(forceRefresh = false) {
    // Toggle loader state
    showState('loading');
    if (forceRefresh) {
        refreshButton.classList.add('loading');
    }

    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const resData = await response.json();
        
        if (resData.success) {
            allEntries = resData.data;
            updateStats(allEntries);
            updateCacheIndicator(resData.cached, resData.last_updated);
            filterAndRender();
            showState('content');
        } else {
            throw new Error(resData.error || 'Server reported failure');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        errorMessage.textContent = error.message || 'An error occurred while connecting to the backend.';
        updateCacheIndicator(null, null, true);
        showState('error');
    } finally {
        refreshButton.classList.remove('loading');
    }
}

// ==========================================================================
// Rendering & Filtering Logic
// ==========================================================================

function filterAndRender() {
    // Clear feed
    feedTimeline.innerHTML = '';
    
    let totalRendered = 0;
    
    allEntries.forEach(entry => {
        // Filter sub-updates
        const matchingUpdates = entry.updates.filter(update => {
            // Category filter check
            const matchesCategory = (currentFilter === 'all' || update.type.toLowerCase() === currentFilter.toLowerCase());
            
            // Search filter check
            let matchesSearch = true;
            if (currentSearch) {
                const query = currentSearch.toLowerCase();
                const contentText = stripHtml(update.content).toLowerCase();
                const typeText = update.type.toLowerCase();
                const dateText = entry.date.toLowerCase();
                matchesSearch = contentText.includes(query) || typeText.includes(query) || dateText.includes(query);
            }
            
            return matchesCategory && matchesSearch;
        });
        
        // Render if there is at least one sub-update match in this date group
        if (matchingUpdates.length > 0) {
            totalRendered += matchingUpdates.length;
            
            const groupDiv = document.createElement('div');
            groupDiv.className = 'release-group';
            
            // Left Date Column
            const dateCol = document.createElement('div');
            dateCol.className = 'release-date-column';
            dateCol.innerHTML = `
                <div class="release-date-card">
                    <h3 class="release-date-title">${entry.date}</h3>
                    <span class="release-time-relative">${formatRelativeTime(entry.updated)}</span>
                </div>
            `;
            
            // Right Items Column
            const itemsCol = document.createElement('div');
            itemsCol.className = 'release-items-column';
            
            matchingUpdates.forEach(update => {
                const card = document.createElement('div');
                card.className = 'update-card';
                
                const badgeClass = update.type.toLowerCase();
                
                // Highlight search keywords inside content safely
                let highlightedContent = update.content;
                if (currentSearch) {
                    highlightedContent = highlightText(update.content, currentSearch);
                }
                
                card.innerHTML = `
                    <div class="update-header">
                        <span class="badge ${badgeClass}">${update.type}</span>
                        <div class="card-actions" style="display:flex; gap:0.6rem; align-items:center;">
                            <button class="card-share-btn" title="Share on X">
                                <svg class="share-x-icon" style="width:11px; height:11px;" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                                </svg>
                            </button>
                            <a href="${entry.link}" target="_blank" rel="noopener noreferrer" class="original-link" title="Open official GCP release notes">
                                <span>Link</span>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                    <polyline points="15 3 21 3 21 9"></polyline>
                                    <line x1="10" y1="14" x2="21" y2="3"></line>
                                </svg>
                            </a>
                        </div>
                    </div>
                    <div class="update-body">${highlightedContent}</div>
                `;
                
                // Tweet share listener on card
                const cardShareBtn = card.querySelector('.card-share-btn');
                if (cardShareBtn) {
                    cardShareBtn.addEventListener('click', (e) => {
                        e.stopPropagation(); // Stop from triggering openDrawer
                        const cleanText = stripHtml(update.content).trim();
                        const textToTweet = `Google Cloud BigQuery Update (${entry.date}):\n"${cleanText.substring(0, 120)}..."`;
                        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(textToTweet)}&url=${encodeURIComponent(entry.link)}`;
                        window.open(url, '_blank', 'width=550,height=420');
                    });
                }

                // Open drawer detailed view on clicking the card
                card.addEventListener('click', (e) => {
                    if (!e.target.closest('.original-link') && !e.target.closest('.card-share-btn')) {
                        openDrawer(entry, update);
                    }
                });
                
                itemsCol.appendChild(card);
            });
            
            groupDiv.appendChild(dateCol);
            groupDiv.appendChild(itemsCol);
            feedTimeline.appendChild(groupDiv);
        }
    });
    
    // Toggle Empty State if no items found
    if (totalRendered === 0) {
        feedTimeline.classList.add('hidden');
        feedEmpty.classList.remove('hidden');
    } else {
        feedTimeline.classList.remove('hidden');
        feedEmpty.classList.add('hidden');
    }
}

// ==========================================================================
// Details Drawer Handler
// ==========================================================================

function openDrawer(entry, update) {
    const drawerBody = document.getElementById('drawer-body');
    const badgeClass = update.type.toLowerCase();
    
    drawerBody.innerHTML = `
        <div class="drawer-header-row" style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 0.5rem;">
            <span class="badge ${badgeClass}">${update.type}</span>
            <span class="drawer-date" style="font-weight:600; color:var(--text-secondary); font-size:0.9rem;">${entry.date}</span>
        </div>
        <h2 class="drawer-title" style="margin-bottom:1rem; border-bottom: 1px solid var(--border-color); padding-bottom: 1rem;">BigQuery Update</h2>
        <div class="drawer-meta-row" style="display:flex; justify-content:space-between; margin-bottom: 1.5rem; font-size:0.8rem; color:var(--text-muted);">
            <span>Updated ${formatRelativeTime(entry.updated)}</span>
            <a href="${entry.link}" target="_blank" rel="noopener noreferrer" class="original-link" style="font-weight:600;">
                <span>View Full Page ↗</span>
            </a>
        </div>
        <div class="drawer-body-text">
            ${update.content}
        </div>
        <div class="drawer-actions" style="margin-top: 2rem; border-top: 1px solid var(--border-color); padding-top: 1.5rem;">
            <button class="share-x-button" id="share-x-btn">
                <svg class="share-x-icon" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>Share on X</span>
            </button>
        </div>
    `;
    
    // Add Share on X click listener
    const shareBtn = document.getElementById('share-x-btn');
    if (shareBtn) {
        shareBtn.addEventListener('click', () => {
            const cleanText = stripHtml(update.content).trim();
            const textToTweet = `Google Cloud BigQuery Update (${entry.date}):\n"${cleanText.substring(0, 120)}..."`;
            const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(textToTweet)}&url=${encodeURIComponent(entry.link)}`;
            window.open(url, '_blank', 'width=550,height=420');
        });
    }

    drawerOverlay.classList.remove('hidden');
    // Short timeout to allow CSS state transitions to fire smoothly
    setTimeout(() => {
        drawerOverlay.classList.add('active');
    }, 20);
    
    // Block scroll under drawer
    document.body.style.overflow = 'hidden';
}

function closeDrawer() {
    drawerOverlay.classList.remove('active');
    setTimeout(() => {
        drawerOverlay.classList.add('hidden');
    }, 250); // Matches CSS slide duration
    
    document.body.style.overflow = '';
}

// ==========================================================================
// Utility Helpers
// ==========================================================================

/**
 * Changes active visible state of main layout
 * @param {'loading'|'error'|'content'} state 
 */
function showState(state) {
    feedLoader.classList.add('hidden');
    feedError.classList.add('hidden');
    feedEmpty.classList.add('hidden');
    feedTimeline.classList.add('hidden');

    if (state === 'loading') {
        feedLoader.classList.remove('hidden');
    } else if (state === 'error') {
        feedError.classList.remove('hidden');
    } else if (state === 'content') {
        feedTimeline.classList.remove('hidden');
    }
}

/**
 * Computes statistics summary from raw entries
 * @param {Array} entries 
 */
function updateStats(entries) {
    let totalFeatures = 0;
    let totalIssues = 0;
    let totalAnnouncements = 0;
    
    entries.forEach(entry => {
        entry.updates.forEach(up => {
            const type = up.type.toLowerCase();
            if (type.includes('feature')) totalFeatures++;
            else if (type.includes('issue')) totalIssues++;
            else if (type.includes('announcement')) totalAnnouncements++;
        });
    });
    
    document.getElementById('stat-total-val').textContent = entries.length;
    document.getElementById('stat-feature-val').textContent = totalFeatures;
    document.getElementById('stat-issue-val').textContent = totalIssues;
    document.getElementById('stat-announcement-val').textContent = totalAnnouncements;
}

/**
 * Updates connection/cache labels in the footer
 */
function updateCacheIndicator(isCached, timestamp, error = false) {
    cacheDot.className = 'cache-dot';
    
    if (error) {
        cacheDot.classList.add('error');
        cacheStatusText.textContent = 'Disconnected';
        return;
    }

    if (isCached) {
        cacheDot.classList.add('cached');
        cacheStatusText.textContent = `Cached (${formatShortTime(timestamp)})`;
    } else {
        cacheDot.classList.add('online');
        cacheStatusText.textContent = `Live (${formatShortTime(timestamp)})`;
    }
}

/**
 * Formats full timestamp into HH:MM time
 */
function formatShortTime(isoString) {
    if (!isoString) return '';
    try {
        const timePart = isoString.split(' ')[1] || '';
        return timePart.substring(0, 5) || 'Recent';
    } catch (e) {
        return 'Recent';
    }
}

/**
 * Strips HTML markup to extract plain search text
 */
function stripHtml(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
}

/**
 * Safely wraps matched search queries inside <mark> tags inside text nodes
 */
function highlightText(htmlContent, searchString) {
    if (!searchString) return htmlContent;
    
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlContent;
    
    const queryReg = new RegExp(`(${escapeRegExp(searchString)})`, 'gi');
    
    function traverse(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent;
            if (queryReg.test(text)) {
                const span = document.createElement('span');
                span.innerHTML = text.replace(queryReg, '<mark>$1</mark>');
                node.parentNode.replaceChild(span, node);
            }
        } else {
            const children = Array.from(node.childNodes);
            children.forEach(traverse);
        }
    }
    
    traverse(tempDiv);
    return tempDiv.innerHTML;
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Calculates human-readable relative timeline duration from feed date metadata
 */
function formatRelativeTime(isoString) {
    if (!isoString) return '';
    try {
        const date = new Date(isoString);
        const now = new Date();
        const diffMs = now - date;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        
        if (diffDays < 0) return 'Just now';
        if (diffDays === 0) return 'Today';
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        if (diffDays < 30) {
            const weeks = Math.floor(diffDays / 7);
            return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
        }
        const months = Math.floor(diffDays / 30);
        return `${months} month${months > 1 ? 's' : ''} ago`;
    } catch (e) {
        return '';
    }
}
