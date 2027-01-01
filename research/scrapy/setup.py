from setuptools import find_packages, setup

setup(
    name="flexhire_pages",
    version="1.0",
    packages=find_packages(),
    entry_points={"scrapy": ["settings = flexhire_pages.settings"]},
)
