// Build-time content only. Both guides use the same provider links, controls,
// clipboard/share handlers and accessibility fallbacks.
const sections = {
  meta: `<title>Make a Recap From Your Strava Export With an AI Assistant | In Motion</title>
    <meta
      name="description"
      content="Get help making a free video and story cards from your Strava export. Copy a prompt or open an assistant. Your activities.csv stays on your device."
    />`,
  heading: `<h1>Make a Strava recap <em>with an assistant.</em></h1>
        <p id="agentHint" class="lead">
          Copy the message, open your assistant and paste it into a new chat. Your Strava CSV stays on your device.
        </p>`,
  message: `<p id="assistantPrompt">
            Help me make a recap from my Strava export with In Motion. Ask which device and year I’m using.
            Guide me through requesting the archive, extracting activities.csv and checking my time zone,
            private workouts and sports. Only use the sample for a walkthrough. I’ll handle sign-in,
            downloads, file selection and sharing. Keep my files, login details and download link out of chat.<!-- assistant-guide -->
          </p>`,
  steps: `<h2>From Strava export to video</h2>
        <ol>
          <li>
            <h3>Request your archive</h3>
            <p>
              Open <a href="https://www.strava.com/athlete/download_my_account" target="_blank" rel="noopener noreferrer">Strava’s export page</a>
              and choose <strong>Request download</strong>. The email can take a few hours.
              If you land in settings, go to <strong>My Account → Download your account → Get Started</strong>.
              <a href="https://support.strava.com/en-us/articles/15401919-how-do-i-export-my-strava-data" target="_blank" rel="noopener noreferrer">Read Strava’s export instructions</a>.
            </p>
          </li>
          <li>
            <h3>Choose activities.csv</h3>
            <p>
              Download the ZIP from the email and extract it on your device.
              Open <a href="./garmin.html?via=assistant">In Motion</a> and choose the English <strong>activities.csv</strong>
              inside the extracted folder. While you wait for the email, try <strong>Play sample</strong>.
            </p>
          </li>
          <li>
            <h3>Check what’s included</h3>
            <p>
              Review your time zone and any missing distance units. The export may include private workouts.
              Uncheck any you want to exclude from both your video and cards. Choose <strong>Create recap</strong>,
              then pick your year.
            </p>
          </li>
          <li>
            <h3>Make it yours</h3>
            <p>
              Use <strong>Video activities</strong> to pick which sports count toward the video.
              Choose <strong>Create MP4</strong> and then <strong>Download MP4</strong>, or open
              <strong>Story gallery</strong> to save cards for any sport you kept during review.
            </p>
          </li>
        </ol>`,
  guidance: `<p>
            Ask which device and year the person uses. Demonstrate with <strong>Play sample</strong> only.
            Let the person handle their Strava account, email, archive, file selection, privacy review,
            downloads and sharing. Never request credentials, private links, screenshots of workouts or files.
          </p>`,
  footer: `<span>In Motion is independent of Strava.</span>
      <a href="./garmin.html?via=assistant">Make a recap from a Strava export →</a>`,
};

export function stravaAssistantPage(baseHtml) {
  const pending = new Set(Object.keys(sections));
  const html = baseHtml.replace(/<!-- assistant:(\w+) -->[\s\S]*?<!-- \/assistant -->/g, (_, name) => {
    if (!pending.delete(name)) throw Error('Unexpected assistant section ' + name);
    return sections[name];
  });
  if (pending.size) throw Error('Missing assistant sections ' + [...pending].join(', '));
  return html.replaceAll('href="./garmin.html?via=assistant"', 'href="./strava.html?via=assistant"');
}
