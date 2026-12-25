# Machine Failure Prediction

This project builds a machine failure prediction pipeline using the AI4I 2020 Predictive Maintenance dataset. It trains several classification models, compares their performance, tunes a Gradient Boosting model, saves the best model to disk, and provides a sample risk-scoring prediction function for new machine readings.

## Overview

The workflow in `machinefailurepredection.py` includes:

- Loading and validating the dataset
- Summarizing class balance, missing values, and duplicates
- Performing exploratory data analysis (EDA) with plots
- Engineering new predictive features
- Splitting data into train and test sets
- Training multiple models:
  - Logistic Regression
  - Decision Tree
  - Random Forest
  - Gradient Boosting
- Evaluating models using accuracy, precision, recall, F1-score, ROC-AUC, and PR-AUC
- Tuning the Gradient Boosting model with grid search
- Saving the best model as a joblib artifact
- Providing a function to predict machine failure risk for new inputs

## Dataset

The project uses the AI4I predictive maintenance CSV dataset (`ai4i_predictive_maintenance.csv`). It contains operational and sensor data for manufacturing equipment and a target column:

- `Machine failure` (`0` = no failure, `1` = failure)

Additional columns include machine type, process conditions, torque, temperature, and tool wear metrics.

## Project Structure

```text
Project/
├── machinefailurepredection.py   # Main training and evaluation script
├── ai4i_predictive_maintenance.csv  # Dataset used for model training
├── artifacts/                     # Saved trained model output directory
├── README.md                     # Project documentation
└── .venv/                        # Virtual environment for dependencies
```

## Requirements

The project relies on Python packages such as:

- pandas
- numpy
- scikit-learn
- matplotlib
- seaborn
- joblib

It is recommended to use a virtual environment.

## Setup

1. Open a terminal in the project folder.
2. Activate the virtual environment if present:

```bash
.venv\Scripts\activate
```

3. Install dependencies if needed:

```bash
pip install pandas numpy scikit-learn matplotlib seaborn joblib
```

## Usage

Run the script from the project root:

```bash
python machinefailurepredection.py
```

Optional arguments:

```bash
python machinefailurepredection.py --data-path ai4i_predictive_maintenance.csv --model-path artifacts/predictive_maintenance_model.joblib --log-level INFO
```

Available options include:

- `--data-path`: path to the dataset CSV
- `--model-path`: path for the saved trained model
- `--skip-eda`: skip exploratory data analysis plots
- `--log-level`: log verbosity (`DEBUG`, `INFO`, `WARNING`, `ERROR`)

## Web Dashboard

The project includes a standalone browser dashboard for exploring the AI4I dataset. Start a local web server from the project root so the dashboard can load the CSV automatically:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in a browser. The dashboard has Overview, Machine fleet, Insights, and Failure log slides in the left navigation. Use **Import data** to load a different CSV with the same columns as the AI4I dataset.

The dashboard reports the source CSV's recorded machine-failure labels and sensor readings. It does not connect to live equipment or run model predictions in the browser.

## Model Output

When the script runs, it:

- prints a dataset summary to the console
- shows EDA plots (unless skipped)
- trains multiple models and logs evaluation metrics
- tunes the best-performing Gradient Boosting model
- saves the final model to `artifacts/predictive_maintenance_model.joblib`
- logs an example prediction for a sample machine operating condition

## Example Prediction Logic

The script includes a `predict_failure()` function that accepts:

- `machine_type`: `"L"`, `"M"`, or `"H"`
- `air_temp`
- `process_temp`
- `rotational_speed`
- `torque`
- `tool_wear`

It constructs engineered features such as:

- temperature difference
- mechanical power
- torque-wear interaction
- machine-type encoded features

Then it returns:

- `failure_probability`
- `risk_category`
- `recommendation`

## Notes

- The target is imbalanced, so the script uses class-weight balancing in several models.
- The model is optimized for monitoring and predictive maintenance workflows.
- The best tuned Gradient Boosting model is the one saved to disk for reuse in production or further evaluation.

## License

This project does not include a specific license file. If you plan to share or reuse it publicly, add an appropriate open-source license before distribution.
