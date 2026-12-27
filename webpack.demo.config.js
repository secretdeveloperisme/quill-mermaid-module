const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = {
  mode: 'development',
  devtool: 'eval-source-map',
  entry: './demo/index.ts',
  output: {
    path: path.resolve(__dirname, 'dist-demo'),
    filename: 'demo.bundle.js',
    clean: true,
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
    new HtmlWebpackPlugin({
      template: './demo/index.html',
      title: 'Quill Mermaid Module — Playground',
    }),
  ],
  devServer: {
    port: 8080,
    hot: true,
    open: false,
  },
};
