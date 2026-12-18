const suffix = ', West Jordan, UT 84081';

export function streetAddress(address: string) {
  return address.trim().replace(/,\s*West Jordan(?:,?\s+(?:UT|Utah))?(?:\s+84081)?$/i, '').trim();
}

export async function postLocation(isSteal: boolean, input: string) {
  if (!isSteal) return { isSteal, address: '', latitude: null, longitude: null };

  return (await lookupAddress(input)).location;
}

export async function lookupAddress(input: string) {
  const street = streetAddress(input);
  if (!street) throw new Error('Enter a street address for this steal.');
  if (missingStreet(street)) throw new Error('Enter the street name after the house number.');
  const address = street + suffix;
  if (address.length > 300) throw new Error('Shorten the address to 300 characters.');
  const params = new URLSearchParams({ q: address, format: 'json', limit: '1', addressdetails: '1', countrycodes: 'us' });
  let match;
  try {
    const response = await fetch('https://nominatim.openstreetmap.org/search?' + params);
    if (!response.ok) throw new Error();
    [match] = await response.json();
  } catch {
    throw new Error('Could not look up the address. Please try again.');
  }
  const latitude = Number.parseFloat(match?.lat);
  const longitude = Number.parseFloat(match?.lon);
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) {
    throw new Error('Enter a valid street address in West Jordan.');
  }
  const details = match.address;
  const house = details?.house_number;
  const road = details?.road;
  const city = details?.city ?? details?.town;
  const suggestedStreet = house && road ? `${house} ${road}` : '';
  const suggestion = suggestedStreet && suggestedStreet.length <= 250 &&
    (!city || city === 'West Jordan') && (!details.postcode || details.postcode === '84081')
    ? suggestedStreet + suffix : null;
  return {
    location: { isSteal: true, address, latitude, longitude },
    suggestion,
    description: match.display_name as string | undefined,
  };
}

export function missingStreet(address: string) {
  return /^\d+[a-z]?$/i.test(streetAddress(address));
}

// A nearby building may have a different house number. Only suggest a street
// when the pin matches the saved number, and leave the final decision to the admin.
export async function suggestFromPin(address: string, latitude: number, longitude: number) {
  const params = new URLSearchParams({
    lat: String(latitude), lon: String(longitude), format: 'json', addressdetails: '1',
  });
  const response = await fetch('https://nominatim.openstreetmap.org/reverse?' + params);
  if (!response.ok) throw new Error('Lookup failed');
  const { address: details } = await response.json();
  const number = streetAddress(address);
  const city = details?.city ?? details?.town;
  if (!missingStreet(address) || details?.house_number !== number ||
      !details.road?.trim() || (city && city !== 'West Jordan') ||
      (details.postcode && details.postcode !== '84081')) return null;
  return number + ' ' + details.road.trim() + suffix;
}
