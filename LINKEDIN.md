# LinkedIn updates

The 16 curated cards work without credentials. To enable newer public text posts, use a LinkedIn app approved for **r_member_social** and the member’s OAuth grant. A normal LinkedIn website sign-in does not provide this permission. See the [LinkedIn Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api).

For local development create an untracked .env.local in the project root with the following server settings. Never use the VITE_ prefix or paste tokens into chat.

    LINKEDIN_PERSON_URN=urn:li:person:YOUR_MEMBER_ID
    LINKEDIN_ACCESS_TOKEN=YOUR_OAUTH_ACCESS_TOKEN
    LINKEDIN_VERSION=202606

Restart Vite. GET /api/linkedin returns a JSON array. An empty array means either no credentials or no qualifying updates. HTTP 503 indicates a failed provider request. Renew expiring access tokens and use a supported LinkedIn API version.

The server reads recent posts in descending creation order and shows up to 12 public, published original text excerpts newer than the manually curated robot post. It excludes private posts and reposts. Media remains on LinkedIn. Reloading the portfolio checks for updates, and open pages poll every 15 minutes while visible. Updates wait until the reader closes.

Vite dev and preview run the handler locally. For production deploy api/linkedin.mjs as a Node serverless function at /api/linkedin alongside dist, with credentials stored in the host’s environment. A static-only upload runs the curated gallery without live sync.
