
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const source = 'assets/icon.png';

const folders = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192
};

async function generateIcons() {
  for (const [folder, size] of Object.entries(folders)) {
    const outputDir = path.join(
      'android/app/src/main/res',
      folder
    );

    fs.mkdirSync(outputDir, { recursive: true });

    await sharp(source)
      .resize(size, size, { fit: 'contain' })
      .png()
      .toFile(path.join(outputDir, 'ic_launcher.png'));

    await sharp(source)
      .resize(size, size, { fit: 'contain' })
      .png()
      .toFile(path.join(outputDir, 'ic_launcher_round.png'));
  }

  console.log('L-controller icons generated successfully!');
}

generateIcons().catch(console.error);
