const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// NO TOKENS NEEDED! Uses Shopify's public endpoints
const SHOPIFY_STORE = 'tastetheplanets';
const STORE_URL = `https://${SHOPIFY_STORE}.myshopify.com`;

// Helper to fetch from public Shopify endpoints
async function fetchPublicData(endpoint) {
  try {
    const response = await axios.get(`${STORE_URL}${endpoint}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching data:', error.message);
    throw error;
  }
}

// Serve OpenAPI schema
app.get('/openapi.json', (req, res) => {
  const schema = {
    "openapi": "3.1.0",
    "info": {
      "title": "Taste The Planets",
      "description": "Browse premium international snacks, chocolates, candies, and gourmet foods from around the world",
      "version": "1.0.0"
    },
    "servers": [
      {
        "url": "https://chatgpt-shopify-2000-products.vercel.app"
      }
    ],
    "paths": {
      "/api/products": {
        "get": {
          "operationId": "getProducts",
          "summary": "Get all products",
          "description": "Fetches ALL products from the store (may take 10-20 seconds for 2000+ products)",
          "responses": {
            "200": {
              "description": "List of all products"
            }
          }
        }
      },
      "/api/search": {
        "get": {
          "operationId": "searchProducts",
          "summary": "Search for products",
          "description": "Search products by keyword (chocolate, Swiss, candy, coffee, etc.)",
          "parameters": [
            {
              "name": "q",
              "in": "query",
              "required": true,
              "description": "Search query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "Search results"
            }
          }
        }
      },
      "/api/product/handle/{handle}": {
        "get": {
          "operationId": "getProductByHandle",
          "summary": "Get product details",
          "description": "Get detailed information about a specific product",
          "parameters": [
            {
              "name": "handle",
              "in": "path",
              "required": true,
              "description": "Product handle (URL-friendly name)",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "Product details"
            }
          }
        }
      },
      "/api/collections": {
        "get": {
          "operationId": "getCollections",
          "summary": "Get product collections",
          "description": "Get all product collections/categories",
          "responses": {
            "200": {
              "description": "List of collections"
            }
          }
        }
      },
      "/api/collection/{handle}": {
        "get": {
          "operationId": "getCollectionProducts",
          "summary": "Get products in a collection",
          "description": "Get all products in a specific collection",
          "parameters": [
            {
              "name": "handle",
              "in": "path",
              "required": true,
              "description": "Collection handle",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "Products in collection"
            }
          }
        }
      },
      "/api/recommendations": {
        "get": {
          "operationId": "getRecommendations",
          "summary": "Get product recommendations",
          "description": "Get recommended or popular products",
          "responses": {
            "200": {
              "description": "Recommended products"
            }
          }
        }
      }
    }
  };
  res.json(schema);
});

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Taste The Planets - ChatGPT Integration (Public API)',
    note: 'No authentication required! Read-only product browsing.',
    store: STORE_URL,
    total_products: '2000+',
    important: '/api/products fetches ALL products and may take 10-20 seconds. Use /api/search for faster results.',
    openapi_schema: '/openapi.json - Import this URL in ChatGPT Actions',
    endpoints: {
      products: '/api/products - Get ALL products (slow but complete)',
      search: '/api/search?q=chocolate - Search products (fast)',
      product: '/api/product/handle/product-handle - Get product details',
      collections: '/api/collections - Browse collections',
      collection: '/api/collection/russia - Products by collection',
      recommendations: '/api/recommendations - Popular products'
    }
  });
});

// Get all products (uses public /products.json endpoint)
app.get('/api/products', async (req, res) => {
  try {
    console.log('Fetching all products from Shopify...');
    
    // Fetch ALL products by paginating through Shopify's API
    const limit = 250; // Shopify's max per page
    let allProducts = [];
    let page = 1;
    let hasMore = true;
    
    // Keep fetching until we get all products
    while (hasMore) {
      try {
        console.log(`Fetching page ${page}...`);
        const data = await fetchPublicData(`/products.json?limit=${limit}&page=${page}`);
        
        if (data.products && data.products.length > 0) {
          allProducts = allProducts.concat(data.products);
          console.log(`Found ${data.products.length} products on page ${page}. Total so far: ${allProducts.length}`);
          
          // If we got fewer than the limit, we're done
          hasMore = data.products.length === limit;
          page++;
          
          // Add small delay to avoid rate limiting
          if (hasMore) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        } else {
          hasMore = false;
        }
      } catch (error) {
        console.error(`Error fetching page ${page}:`, error.message);
        hasMore = false;
      }
    }
    
    console.log(`Total products fetched: ${allProducts.length}`);
    
    // Format all products
    const products = allProducts.map(p => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      description: p.body_html?.replace(/<[^>]*>/g, '').substring(0, 300) || '',
      vendor: p.vendor,
      product_type: p.product_type,
      price: p.variants[0]?.price || 'N/A',
      compare_at_price: p.variants[0]?.compare_at_price,
      available: p.variants[0]?.available || false,
      image: p.images[0]?.src || null,
      images: p.images.map(img => img.src),
      url: `${STORE_URL}/products/${p.handle}`,
      tags: p.tags,
      created_at: p.created_at,
      variants: p.variants.map(v => ({
        id: v.id,
        title: v.title,
        price: v.price,
        compare_at_price: v.compare_at_price,
        available: v.available,
        option1: v.option1,
        option2: v.option2,
        option3: v.option3
      }))
    }));
    
    res.json({
      success: true,
      count: products.length,
      total_pages: page - 1,
      store: STORE_URL,
      note: 'Fetched all available products from Shopify',
      products
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Search products (uses collections and filters)
app.get('/api/search', async (req, res) => {
  try {
    const query = (req.query.q || '').toLowerCase();
    
    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Search query is required'
      });
    }
    
    // For large catalogs, fetch in smaller chunks and filter
    const limit = 250; // Shopify's max per page
    let allProducts = [];
    let page = 1;
    let hasMore = true;
    
    // Fetch up to 3 pages (750 products) to search through
    while (hasMore && page <= 8) {
      try {
        const data = await fetchPublicData(`/products.json?limit=${limit}&page=${page}`);
        if (data.products && data.products.length > 0) {
          allProducts = allProducts.concat(data.products);
          hasMore = data.products.length === limit;
          page++;
        } else {
          hasMore = false;
        }
      } catch (error) {
        console.error(`Error fetching page ${page}:`, error.message);
        hasMore = false;
      }
    }
    
    // Filter products by search query
    const filtered = allProducts.filter(p => {
      const searchText = `${p.title} ${p.body_html} ${p.tags} ${p.vendor} ${p.product_type}`.toLowerCase();
      return searchText.includes(query);
    });
    
    // Return top 20 matches
    const products = filtered.slice(0, 20).map(p => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      description: p.body_html?.replace(/<[^>]*>/g, '').substring(0, 300) || '',
      vendor: p.vendor,
      product_type: p.product_type,
      price: p.variants[0]?.price || 'N/A',
      available: p.variants[0]?.available || false,
      image: p.images[0]?.src || null,
      url: `${STORE_URL}/products/${p.handle}`,
      tags: p.tags
    }));
    
    res.json({
      success: true,
      query: query,
      count: products.length,
      products
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get single product by handle (URL-friendly name)
app.get('/api/product/handle/:handle', async (req, res) => {
  try {
    const handle = req.params.handle;
    const data = await fetchPublicData(`/products/${handle}.json`);
    const p = data.product;
    
    const product = {
      id: p.id,
      title: p.title,
      handle: p.handle,
      description: p.body_html?.replace(/<[^>]*>/g, '') || '',
      vendor: p.vendor,
      product_type: p.product_type,
      tags: p.tags,
      price: p.variants[0]?.price || 'N/A',
      compare_at_price: p.variants[0]?.compare_at_price,
      images: p.images.map(img => ({
        url: img.src,
        alt: img.alt
      })),
      variants: p.variants.map(v => ({
        id: v.id,
        title: v.title,
        price: v.price,
        compare_at_price: v.compare_at_price,
        available: v.available,
        sku: v.sku,
        weight: v.weight,
        weight_unit: v.weight_unit,
        options: {
          option1: v.option1,
          option2: v.option2,
          option3: v.option3
        }
      })),
      options: p.options,
      url: `${STORE_URL}/products/${p.handle}`,
      created_at: p.created_at,
      updated_at: p.updated_at
    };
    
    res.json({
      success: true,
      product
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: 'Product not found'
    });
  }
});

// Get collections
app.get('/api/collections', async (req, res) => {
  try {
    const data = await fetchPublicData('/collections.json');
    
    const collections = data.collections.map(c => ({
      id: c.id,
      title: c.title,
      handle: c.handle,
      description: c.body_html?.replace(/<[^>]*>/g, '') || '',
      image: c.image?.src || null,
      url: `${STORE_URL}/collections/${c.handle}`,
      products_count: c.products_count || 'N/A'
    }));
    
    res.json({
      success: true,
      count: collections.length,
      collections
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get products from a specific collection
app.get('/api/collection/:handle', async (req, res) => {
  try {
    const handle = req.params.handle;
    const data = await fetchPublicData(`/collections/${handle}/products.json`);
    
    const products = data.products.map(p => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      description: p.body_html?.replace(/<[^>]*>/g, '').substring(0, 300) || '',
      price: p.variants[0]?.price || 'N/A',
      available: p.variants[0]?.available || false,
      image: p.images[0]?.src || null,
      url: `${STORE_URL}/products/${p.handle}`
    }));
    
    res.json({
      success: true,
      collection: handle,
      count: products.length,
      products
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: 'Collection not found'
    });
  }
});

// Recommend products (basic algorithm)
app.get('/api/recommendations', async (req, res) => {
  try {
    const data = await fetchPublicData('/products.json?limit=100');
    
    // Simple recommendation: newest products or featured
    const recommended = data.products
      .slice(0, 10)
      .map(p => ({
        id: p.id,
        title: p.title,
        handle: p.handle,
        price: p.variants[0]?.price || 'N/A',
        image: p.images[0]?.src || null,
        url: `${STORE_URL}/products/${p.handle}`,
        reason: 'Popular choice'
      }));
    
    res.json({
      success: true,
      count: recommended.length,
      recommendations: recommended
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// For local testing
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`✅ Server running on port ${PORT}`);
    console.log(`✅ No authentication required!`);
    console.log(`✅ Using public Shopify endpoints`);
  });
}

module.exports = app;
