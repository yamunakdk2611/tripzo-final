/** Hotel photos, facilities and nearby places are edited as one line per item. */

export function contentToText(content) {
  const images = (content.images || [])
    .map((image) => {
      const parts = [image.imageUrl];
      if (image.altText || image.isPrimary) parts.push(image.altText || '');
      if (image.isPrimary) parts.push('primary');
      return parts.join(' | ');
    })
    .join('\n');
  const amenities = (content.amenities || []).map((item) => item.name).join('\n');
  const places = (content.nearbyPlaces || [])
    .map((place) =>
      [place.name, place.category || '', place.distanceKm ?? '', place.estimatedMinutes ?? ''].join(' | ').replace(/( \| )+$/, ''),
    )
    .join('\n');
  return { images, amenities, places };
}

const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);

export function textToContent({ images, amenities, places }) {
  return {
    images: lines(images).map((line) => {
      const [imageUrl, altText = '', flag = ''] = line.split('|').map((part) => part.trim());
      return { imageUrl, altText, isPrimary: flag.toLowerCase() === 'primary' };
    }),
    amenities: lines(amenities).map((name) => ({ name })),
    nearbyPlaces: lines(places).map((line) => {
      const [name, category = '', distanceKm = '', estimatedMinutes = ''] = line.split('|').map((part) => part.trim());
      return { name, category, distanceKm, estimatedMinutes };
    }),
  };
}
