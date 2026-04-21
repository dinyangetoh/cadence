import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>SocialOrbit</h1>
      <p>Static web app — point <code>NEXT_PUBLIC_API_URL</code> at the API for production builds.</p>
      <ul>
        <li>
          <Link href="/inbox">Inbox</Link>
        </li>
        <li>
          <Link href="/people">People</Link>
        </li>
        <li>
          <Link href="/commitments">Commitments &amp; brief</Link>
        </li>
        <li>
          <Link href="/login">Log in</Link>
        </li>
        <li>
          <Link href="/signup">Sign up</Link>
        </li>
      </ul>
    </main>
  );
}
