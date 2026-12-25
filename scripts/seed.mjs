// Dev seed generator: emits a Hono CLI batch that registers fake users and
// creates posts, follows, likes, reposts, and comments through the real routes.
//
// Usage (fresh local DB, or pass the next free post id):
//   node scripts/seed.mjs --base-post-id 2 | npx hono batch -
//
// Assumes the seed usernames are not taken and --base-post-id is the id the
// next created post will receive (1 on a fresh DB). All seed accounts use
// the password "password123". Local dev only -- never run against production.

const args = process.argv.slice(2)
let basePostId = 1
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--base-post-id') basePostId = Number(args[++i])
}
if (!Number.isInteger(basePostId) || basePostId < 1) {
  console.error('--base-post-id must be a positive integer')
  process.exit(1)
}

// Deterministic PRNG so the generated graph is stable between runs.
function mulberry32(seed) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rng = mulberry32(1234567)

const users = [
  { username: 'maya_', display: 'Maya', bio: 'building in public, one commit at a time' },
  { username: 'leo_dev', display: 'Leo', bio: 'frontend tinkerer, css enjoyer' },
  { username: 'priya', display: 'Priya Sharma', bio: 'data person. charts over opinions' },
  { username: 'sam_codes', display: 'Sam', bio: 'backend enjoyer, api hoarder' },
  { username: 'zoe', display: 'Zoe Park', bio: 'design systems and dark mode' },
  { username: 'arjun', display: 'Arjun Mehta', bio: 'shipping side projects at 2am' },
  { username: 'nina', display: 'Nina Rossi', bio: 'photographer, occasional poster' },
  { username: 'omar', display: 'Omar Haddad', bio: 'cloud enjoyer, serverless skeptic' },
  { username: 'tara', display: 'Tara Nair', bio: 'books, builds, bad puns' },
  { username: 'kabir', display: 'Kabir Anand', bio: 'open source contributor' },
  { username: 'isla', display: 'Isla Murray', bio: 'trail runner, devrel' },
  { username: 'dev_patel', display: 'Dev Patel', bio: 'typescript enjoyer' },
]

// 40 posts total across the 12 users.
const postsPerUser = [5, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 4]

const POST_TEXTS = [
  'shipping v1 today. it is not perfect and that is exactly the point',
  'unpopular opinion: boring technology ships boring reliable products',
  'deleted 400 lines of code today. best commit of my career',
  'the deploy went through on the first try. suspicious',
  'note to self: read the error message. all of it. before panicking',
  'dark mode is not a feature, it is a lifestyle',
  'my code works and I have no idea why. do not touch it',
  'meetings that could have been a pull request: a memoir',
  'finally migrated the monolith. the monolith migrated back',
  'hot take: tabs vs spaces is a distraction from the real spacing problem, indentation of thought',
  'built a tiny habit tracker this weekend. day 1 of not breaking the streak',
  'the best debugger is a good night of sleep',
  'refactored the legacy module. it was me. I wrote it last year',
  'documentation is just comments that survived',
  'we moved to weekly deploys and nobody noticed. that is the dream',
  'sometimes the fix is one line and three days of staring',
  'open sourced my dotfiles. welcome to my chaos',
  'the algorithm showed me a post from 2019 today and honestly? still holds up',
  'learning to say "it works on my machine" with my whole chest',
  'small PRs, fast reviews, happy team. that is the whole playbook',
  'turned my old laptop into a home server. it now runs my entire personality',
  'weekend project status: it compiles. that is where we are',
  'every senior engineer was once a junior who broke production on a Friday',
  'coffee first. architecture decisions second. regrets third',
  'the feed is finally loading fast. users will never know what it took',
  'to anyone who ever rubber ducked a segfault at 3am: a moment of silence',
  'I keep a list of ideas in a notes app. the list has a list now',
  'good naming is 80 percent of debugging',
  'renamed a variable and the whole team cheered. naming things is hard, part 2',
  'progress report: the side project has a landing page. the product remains theoretical',
  'some days you ship features. some days you fix a typo in the README. balance',
  'the comments in this codebase are better written than most blog posts',
  'just learned my framework has a built-in for that. year three, day one of learning',
  'a calm timeline is a feature, not a lack of content',
  'reminder: your first version does not need a waitlist',
  'explaining my own code in a code review is the real standup',
  'the bug was in the code I wrote before coffee. case closed',
  'started a changelog for my own projects. future me says thanks',
  'shipping on a Friday and getting away with it. living dangerously',
  'this app went from empty demo to a place with actual conversations. we are so back',
]

const COMMENT_TEXTS = [
  'this is so real',
  'needed to hear this today',
  'instant bookmark',
  'hard agree',
  'the algorithm finally did something right',
  'underrated post honestly',
  'saving this for later',
  'how did you even do that',
  'this deserves more reach',
  'shipping this energy all year',
]

const PASSWORD = 'password123'
const steps = []
const allPosts = []
let nextPostId = basePostId
let commentIdx = 0

const enc = encodeURIComponent

users.forEach((user, i) => {
  steps.push({
    method: 'POST',
    path: '/register',
    body: 'username=' + user.username + '&password=' + PASSWORD,
    expect: { status: 200 },
  })
  steps.push({
    method: 'POST',
    path: '/profile',
    body: 'display_name=' + enc(user.display) + '&bio=' + enc(user.bio),
    expect: { status: 200 },
  })

  for (let p = 0; p < postsPerUser[i]; p++) {
    const text = POST_TEXTS[allPosts.length]
    allPosts.push({ id: nextPostId++, author: i })
    steps.push({
      method: 'POST',
      path: '/posts',
      body: 'content=' + enc(text),
      expect: { status: 200 },
    })
  }

  // Follow earlier users (user 0 most likely, to build a real follower graph).
  for (let j = 0; j < i; j++) {
    const prob = j === 0 ? 0.85 : 0.45
    if (rng() < prob) {
      steps.push({ method: 'POST', path: '/users/' + users[j].username + '/follow', expect: { status: 200 } })
    }
  }

  // Engage with earlier users' posts.
  for (const post of allPosts) {
    if (post.author === i) continue
    if (rng() < 0.3) {
      steps.push({ method: 'POST', path: '/posts/' + post.id + '/like', expect: { status: 200 } })
    }
    if (rng() < 0.1) {
      steps.push({ method: 'POST', path: '/posts/' + post.id + '/repost', expect: { status: 200 } })
    }
    if (rng() < 0.22) {
      const text = COMMENT_TEXTS[commentIdx++ % COMMENT_TEXTS.length]
      steps.push({
        method: 'POST',
        path: '/posts/' + post.id + '/comments',
        body: 'content=' + enc(text),
        expect: { status: 200 },
      })
    }
  }
})

for (const step of steps) {
  console.log(JSON.stringify(step))
}

