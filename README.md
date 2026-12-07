# Secret Santa App

A secure, mobile-responsive Secret Santa application built with Next.js, MongoDB, and Tailwind CSS.

## Features
- **Role-based Dashboards**: Separate views for Organizers and Participants.
- **Secure Matching**: Organizers trigger the match but can't see who got whom.
- **Rich UI**: Glassmorphism design with animations.
- **Claim Flow**: Users claim their pre-assigned accounts.

## Local Development

1. **Install Node.js 20.19 or newer**, then install dependencies:
   ```bash
   npm ci
   ```

2. **Environment Variables**:
   Create a `.env.local` file in the root directory:
   ```env
   MONGODB_URI=mongodb://localhost:27017/secret-santa
   JWT_SECRET=your-super-secret-key-change-me
   ```

3. **Run Locally**:
   ```bash
   npm run dev
   ```

4. **Initial Setup**:
   - Open `http://localhost:3000` and register an organizer account.
   - Add participants from the organizer dashboard. Each participant receives a generated username and claims it from the login screen.

## Organizer Workflow

1. Recreate participant accounts before restoring old match history. A restored pair refers to the current participant records.
2. Under **Önceki Eşleşmeler**, enter each remembered giver and receiver from 2025. Direction matters: `Ali -> Ayşe` prevents Ali from drawing Ayşe again.
3. Create the 2027 event, select its participants, and start the draw. Stored manual pairs and all matches made by this deployment are excluded automatically.
4. If the API reports that no valid match exists, the participant set has exhausted its available combinations. Remove an incorrect manual history entry or add participants; do not repeatedly reshuffle.

Generated matches remain hidden from the organizer. Only manually entered historical pairs are listed in the dashboard.

## Data Recovery and Backups

The deleted MongoDB data cannot be reconstructed from this repository. Restore 2025 pairs from messages, screenshots, or participant recollection, then enter them through **Önceki Eşleşmeler**.

MongoDB Atlas free tier is the live database, not a backup. Before and after every annual draw, export it with MongoDB Database Tools:

```powershell
mongodump --uri="$env:MONGODB_URI" --archive="secret-santa-$(Get-Date -Format yyyy-MM-dd).archive.gz" --gzip
```

Test restoration into a separate database:

```powershell
mongorestore --uri="$env:MONGODB_RESTORE_URI" --archive="secret-santa-2027-12-01.archive.gz" --gzip
```

Keep the archive outside the hosting account that runs the app. Rotate the Atlas database password and `JWT_SECRET` after an infrastructure compromise, review Atlas network access, and use separate development and production databases.

## Deployment (Vercel)

1. **Database**: 
   - Create a free MongoDB cluster on [MongoDB Atlas](https://www.mongodb.com/atlas/database).
   - Get your connection string (e.g., `mongodb+srv://<user>:<password>@cluster0.mongodb.net/secret-santa`).

2. **Vercel Project**:
   - Import this repository to Vercel.
   - In **Settings > Environment Variables**, add:
     - `MONGODB_URI`: Your MongoDB Atlas connection string.
     - `JWT_SECRET`: A long random string (e.g., generated via `openssl rand -base64 32`).
    - Set the project runtime to Node.js 20.19 or newer.

3. **Deploy**:
   - Click Deploy. Vercel will build and host your app.
