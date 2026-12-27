const path = require('path');
const webpack = require('webpack');

module.exports = {
  mode: 'production',
  devtool: false,
  entry: './demo/index.ts',
  output: {
    path: path.resolve(__dirname, 'playground'),
    filename: 'index.js',
    clean: false,
  },
  resolve: {
    extensions: ['.ts', '.js'],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: [
          {
            loader: 'ts-loader',
            options: {
              compilerOptions: {
                declaration: false,
                declarationMap: false,
              },
            },
          },
        ],
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
      {
        // d3 v7 declares sideEffects: false, causing Webpack 5 to drop d3-transition's
        // prototype augmentation (.transition) required by Mermaid's bindFunctions tooltips.
        test: /[\\/]node_modules[\\/]d3[\\/]/,
        sideEffects: true,
      },
    ],
  },
  plugins: [
    // Keep all Mermaid lazy diagram chunks inside playground/index.js so it works standalone.
    new webpack.optimize.LimitChunkCountPlugin({
      maxChunks: 1,
    }),
  ],
  performance: {
    hints: false,
  },
};
