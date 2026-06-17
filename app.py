import xml.etree.ElementTree as ET
import re
import requests
import logging
import datetime
from flask import Flask, jsonify, render_template, request

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

# Cache for parsed release notes
cache = {
    'data': None,
    'last_updated': None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
NAMESPACES = {'atom': 'http://www.w3.org/2005/Atom'}

def parse_content_html(content_html):
    """
    Parses content HTML to split updates by <h3> headers.
    Returns a list of dictionaries with 'type' and 'content'.
    """
    if not content_html:
        return []
        
    # Split content by <h3>...</h3> headers (case-insensitive)
    parts = re.split(r'(?i)<h3>(.*?)</h3>', content_html)
    sub_updates = []
    
    if len(parts) > 1:
        # First part (index 0) is text before the first <h3> (should be empty or whitespace)
        for i in range(1, len(parts), 2):
            update_type = parts[i].strip()
            # Clean up the HTML content that follows this header
            update_content = parts[i+1].strip() if i+1 < len(parts) else ""
            sub_updates.append({
                'type': update_type,
                'content': update_content
            })
    else:
        # Fallback if no <h3> tags are found
        sub_updates.append({
            'type': 'General',
            'content': content_html
        })
        
    return sub_updates

def fetch_and_parse_feed(force_refresh=False):
    """
    Fetches the Atom feed and parses it into a structured list.
    Utilizes in-memory caching.
    """
    global cache
    
    if not force_refresh and cache['data'] is not None:
        logger.info("Returning cached release notes")
        return cache['data'], True
        
    logger.info("Fetching fresh release notes from Google Cloud")
    try:
        response = requests.get(FEED_URL, headers={'User-Agent': 'Mozilla/5.0'}, timeout=10)
        response.raise_for_status()
        
        # Parse XML
        root = ET.fromstring(response.content)
        entries = []
        
        for entry in root.findall('atom:entry', NAMESPACES):
            title = entry.find('atom:title', NAMESPACES)
            title_text = title.text.strip() if title is not None else "Unknown Date"
            
            updated = entry.find('atom:updated', NAMESPACES)
            updated_text = updated.text.strip() if updated is not None else ""
            
            # Find the alternative link or first link
            link_elem = entry.find('atom:link[@rel="alternate"]', NAMESPACES)
            if link_elem is None:
                link_elem = entry.find('atom:link', NAMESPACES)
            link_href = link_elem.attrib.get('href', '') if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', NAMESPACES)
            content_html = content_elem.text if content_elem is not None else ""
            
            sub_updates = parse_content_html(content_html)
            
            entries.append({
                'date': title_text,
                'updated': updated_text,
                'link': link_href,
                'raw_content': content_html,
                'updates': sub_updates
            })
            
        cache['data'] = entries
        cache['last_updated'] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        return entries, False
    except Exception as e:
        logger.error(f"Error fetching or parsing release notes feed: {e}")
        # If fetch fails but we have cached data, return cached data
        if cache['data'] is not None:
            logger.info("Returning cached data due to fetch failure")
            return cache['data'], True
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        notes, was_cached = fetch_and_parse_feed(force_refresh=force_refresh)
        return jsonify({
            'success': True,
            'cached': was_cached,
            'last_updated': cache['last_updated'],
            'data': notes
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
