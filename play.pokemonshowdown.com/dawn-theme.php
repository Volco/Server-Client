<?php

// Mirror only Showdown's sanitized theme, never the editable /custom.css or a user-supplied URL.
$source = 'https://play.pokemonshowdown.com/customcss.php?server=dawn';
$dir = sys_get_temp_dir() . '/dawn-theme';
if (!is_dir($dir)) @mkdir($dir, 0700);
$private = is_dir($dir) && !is_link($dir) && is_writable($dir) && !(fileperms($dir) & 0077);

// Store the upstream expiry as the file timestamp so browsers never restart its full lifetime.
$file = $dir . '/theme.css';
$expires = $private ? @filemtime($file) : false;
if ($private && $expires <= time() && function_exists('curl_init')) {
	// Only one worker refreshes. Other visitors can still read the last complete stylesheet.
	$lock = @fopen($dir . '/refresh.lock', 'c');
	if ($lock && flock($lock, LOCK_EX | LOCK_NB)) {
		$until = time() + 300;
		$curl = curl_init($source);
		curl_setopt_array($curl, [
			CURLOPT_RETURNTRANSFER => true,
			CURLOPT_ENCODING => '',
			CURLOPT_TIMEOUT => 3,
			CURLOPT_HEADERFUNCTION => function ($curl, $line) use (&$until) {
				if (stripos($line, 'Expires:') === 0) $until = strtotime(substr($line, 8)) ?: $until;
				return strlen($line);
			},
		]);
		$css = curl_exec($curl);
		if ($css && curl_getinfo($curl, CURLINFO_HTTP_CODE) === 200 &&
			preg_match('~^text/css(?:;|$)~i', curl_getinfo($curl, CURLINFO_CONTENT_TYPE))) {
			$temp = $dir . '/theme.tmp';
			$until = min($until, time() + 3600);
			if (file_put_contents($temp, $css) === strlen($css) && touch($temp, $until) && rename($temp, $file)) {
				$expires = $until;
			}
		} else if ($expires) {
			// Back off briefly during an upstream outage.
			$expires = time() + 30;
			touch($file, $expires);
		}
		fclose($lock);
	}
}

if (!$expires) {
	header('Cache-Control: no-store');
	header('Location: ' . $source);
	exit;
}
header('Content-Type: text/css; charset=UTF-8');
header('Cache-Control: public, max-age=' . max(0, $expires - time()));
readfile($file);
